import { Injectable, ConflictException, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../database/prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { authenticator } from 'otplib';
import * as qrcode from 'qrcode';

const DUMMY_HASH = '$argon2id$v=19$m=65536,t=3,p=4$dGVzdHNhbHR0ZXN0$Q2hhbmdlTWVDaGFuZ2VNZQ';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const emailHash = crypto.createHash('sha256').update(normalizedEmail).digest('hex');

    const existingUser = await this.prisma.user.findUnique({
      where: { emailHash },
    });

    if (existingUser) {
      throw new ConflictException('Un compte avec cet e-mail existe déjà.');
    }

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        emailHash: emailHash,
        passwordHash: passwordHash,
        globalRole: dto.globalRole,
        profile: {
          create: {
            firstName: dto.firstName,
            lastName: dto.lastName,
            profileType: dto.profileType,
          },
        },
      },
      select: {
        id: true,
        email: true,
        globalRole: true,
        status: true,
        createdAt: true,
        profile: true,
      },
    });

    return {
      message: 'Compte créé avec succès.',
      user,
    };
  }

  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.toLowerCase().trim();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      await argon2.verify(DUMMY_HASH, dto.password);
      throw new UnauthorizedException('Identifiants invalides.');
    }

    const isPasswordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Identifiants invalides.');
    }

    if (user.status !== 'ACTIVE' || user.deletedAt !== null) {
      throw new UnauthorizedException('Ce compte est inactif, suspendu ou a été supprimé.');
    }

    if ((user.globalRole === 'CLIENT_ADMIN' || user.globalRole === 'SUPER_ADMIN') && !user.twoFactorEnabled) {
      throw new UnauthorizedException('La double authentification (2FA) est obligatoire.');
    }

    const payload = { sub: user.id, email: user.email, role: user.globalRole };

    return {
      message: 'Connexion réussie.',
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        globalRole: user.globalRole,
      },
    };
  }

  async anonymizeAccount(userId: string) {
    const anonymizedEmail = `deleted_${userId}@anonymized.local`;
    
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        email: anonymizedEmail,
        emailHash: crypto.createHash('sha256').update(anonymizedEmail).digest('hex'),
        passwordHash: 'DELETED_ACCOUNT',
        status: 'SUSPENDED',
        deletedAt: new Date(),
        profile: {
          update: {
            firstName: 'Utilisateur',
            lastName: 'Anonymisé',
            bio: null,
            city: null,
            institution: null,
          }
        }
      },
    });

    return { message: 'Compte anonymisé avec succès.' };
  }

  async generate2FASecret(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Utilisateur introuvable.');

    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.email, 'FasoHack', secret);

    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecret: secret },
    });

    const qrCodeUrl = await qrcode.toDataURL(otpauthUrl);

    return { secret, qrCodeUrl };
  }

  async enable2FA(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorSecret) {
      throw new BadRequestException('Aucun secret 2FA généré.');
    }

    const isValid = authenticator.verify({ token: code, secret: user.twoFactorSecret });
    if (!isValid) {
      throw new BadRequestException('Code 2FA invalide.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true },
    });

    return { message: 'Double authentification activée avec succès.' };
  }
}
