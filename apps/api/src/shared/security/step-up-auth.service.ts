import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { authenticator } from 'otplib';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../crypto/crypto.service';

export interface StepUpConfirmationInput {
  currentPassword?: string;
  totpCode?: string;
}

@Injectable()
export class StepUpAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
  ) {}

  // §7.4 : Confirmation renforcée par mot de passe ou code TOTP 2FA avant action critique
  async assertConfirmed(userId: string, input?: StepUpConfirmationInput): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        deletedAt: true,
        passwordHash: true,
        twoFactorEnabled: true,
        twoFactorSecretEncrypted: true,
        twoFactorKeyVersion: true,
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE || user.deletedAt !== null) {
      throw new UnauthorizedException('Compte inactif ou introuvable.');
    }

    const totp = input?.totpCode?.trim();
    const password = input?.currentPassword;

    if (totp) {
      if (!user.twoFactorEnabled || !user.twoFactorSecretEncrypted) {
        throw new UnauthorizedException('La double authentification (2FA) n’est pas activée sur ce compte.');
      }
      const secret = this.cryptoService.decrypt(
        user.twoFactorSecretEncrypted,
        user.twoFactorKeyVersion,
      );
      if (authenticator.verify({ token: totp, secret })) {
        return;
      }
      throw new UnauthorizedException('Code 2FA de confirmation invalide.');
    }

    if (password) {
      const valid = await argon2.verify(user.passwordHash, password).catch(() => false);
      if (valid) {
        return;
      }
      throw new UnauthorizedException('Mot de passe de confirmation invalide.');
    }

    throw new UnauthorizedException(
      'Confirmation renforcée requise : fournissez votre mot de passe actuel ou votre code 2FA.',
    );
  }
}
