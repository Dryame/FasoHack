import { Injectable, ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../database/prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new ConflictException('Un compte avec cet e-mail existe déjà.');
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const emailHash = crypto.createHash('sha256').update(dto.email).digest('hex');

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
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
    // 1. Trouver l'utilisateur
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      throw new UnauthorizedException('Identifiants invalides.');
    }

    // 2. Vérifier le mot de passe
    const isPasswordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Identifiants invalides.');
    }

    // 3. RG04 : Bloquer si 2FA obligatoire et non configuré
    if ((user.globalRole === 'CLIENT_ADMIN' || user.globalRole === 'SUPER_ADMIN') && !user.twoFactorEnabled) {
        throw new UnauthorizedException('La double authentification (2FA) est obligatoire pour ce compte. Veuillez la configurer.');
    }

    // 4. Générer le JWT
    const payload = { sub: user.id, email: user.email, role: user.globalRole };
    
    return {
      message: 'Connexion réussie.',
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        globalRole: user.globalRole
      }
    };
  }
}