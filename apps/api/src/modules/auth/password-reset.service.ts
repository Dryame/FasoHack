import { BadRequestException, Injectable } from '@nestjs/common';
import { TokenPurpose, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';
import { MailerService } from '../../shared/mail/mailer.service';
import { AuditService } from '../audit/audit.service';

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class PasswordResetService {
  private readonly appPublicUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly mailerService: MailerService,
    private readonly auditService: AuditService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.appPublicUrl = configService.get('APP_PUBLIC_URL', { infer: true });
  }

  async requestReset(rawEmail: string): Promise<{ message: string }> {
    const emailHash = this.cryptoService.blindIndex(rawEmail.toLowerCase().trim());
    const user = await this.prisma.user.findUnique({ where: { emailHash } });

    if (user && user.status === UserStatus.ACTIVE && user.deletedAt === null) {
      const rawToken = this.cryptoService.generateSecureToken(32);
      await this.prisma.verificationToken.create({
        data: {
          userId: user.id,
          purpose: TokenPurpose.PASSWORD_RESET,
          tokenHash: this.cryptoService.hashToken(rawToken),
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      });
      const resetLink = `${this.appPublicUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      await this.mailerService.sendMail({
        to: user.email,
        subject: 'FasoHack — Réinitialisation de votre mot de passe',
        text: `Utilisez ce lien valable 1 heure pour réinitialiser votre mot de passe : ${resetLink}`,
      });
    }

    return { message: 'Si cette adresse est associée à un compte actif, un e-mail a été envoyé.' };
  }

  async resetPassword(rawToken: string, newPassword: string, ipAddress?: string): Promise<{ message: string }> {
    const tokenHash = this.cryptoService.hashToken(rawToken);
    const tokenRecord = await this.prisma.verificationToken.findUnique({ where: { tokenHash } });

    if (
      !tokenRecord ||
      tokenRecord.purpose !== TokenPurpose.PASSWORD_RESET ||
      tokenRecord.usedAt !== null ||
      tokenRecord.expiresAt <= new Date()
    ) {
      throw new BadRequestException('Lien de réinitialisation invalide ou expiré.');
    }

    const newPasswordHash = await argon2.hash(newPassword, { type: argon2.argon2id });

    // AUT-05 : Changement du mot de passe + révocation immédiate de toutes les sessions actives
    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.update({ where: { id: tokenRecord.id }, data: { usedAt: new Date() } });
      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: { passwordHash: newPasswordHash, failedLoginAttempts: 0, lockedUntil: null },
      });
      await tx.session.updateMany({
        where: { userId: tokenRecord.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.auditService.record(
        {
          actorId: tokenRecord.userId,
          action: 'AUTH_PASSWORD_RESET',
          targetType: 'User',
          targetId: tokenRecord.userId,
          ipAddress,
        },
        tx,
      );
    });

    return { message: 'Mot de passe mis à jour. Veuillez vous reconnecter.' };
  }
}
