import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { authenticator } from 'otplib';
import * as qrcode from 'qrcode';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';
import { AuditService } from '../audit/audit.service';
import { SessionService, type SessionTokens } from './session.service';

const BACKUP_CODES_COUNT = 8;

@Injectable()
export class TwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly sessionService: SessionService,
    private readonly auditService: AuditService,
  ) {}

  async generateSecret(userId: string): Promise<{ secret: string; qrCodeUrl: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Utilisateur introuvable.');
    }
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.email, 'FasoHack', secret);
    const encrypted = this.cryptoService.encrypt(secret);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorSecretEncrypted: encrypted.ciphertext,
        twoFactorKeyVersion: encrypted.keyVersion,
      },
    });

    const qrCodeUrl = await qrcode.toDataURL(otpauthUrl);
    return { secret, qrCodeUrl };
  }

  async enable2FA(
    userId: string,
    code: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<{ message: string; backupCodes: string[]; tokens: SessionTokens }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorSecretEncrypted) {
      throw new BadRequestException('Aucun secret 2FA généré.');
    }

    const secret = this.cryptoService.decrypt(user.twoFactorSecretEncrypted, user.twoFactorKeyVersion);
    if (!authenticator.verify({ token: code, secret })) {
      throw new BadRequestException('Code 2FA invalide.');
    }

    const plainBackupCodes = this.buildPlainBackupCodes();
    await this.persistEnabled2FA(user.id, plainBackupCodes, meta.ipAddress);

    const tokens = await this.sessionService.createSession(
      { id: user.id, email: user.email, globalRole: user.globalRole },
      meta,
    );

    return {
      message: 'Double authentification activée avec succès.',
      backupCodes: plainBackupCodes,
      tokens,
    };
  }

  async verifyLoginChallenge(
    userId: string,
    code: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<{ tokens: SessionTokens; user: { id: string; email: string; globalRole: string } }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecretEncrypted) {
      throw new UnauthorizedException('2FA non configurée pour ce compte.');
    }

    const secret = this.cryptoService.decrypt(user.twoFactorSecretEncrypted, user.twoFactorKeyVersion);
    const isTotpValid = authenticator.verify({ token: code, secret });

    if (!isTotpValid && !(await this.consumeBackupCode(user.id, code))) {
      await this.auditService.record({
        actorId: user.id,
        action: 'AUTH_2FA_FAILED',
        targetType: 'User',
        targetId: user.id,
        ipAddress: meta.ipAddress,
      });
      throw new UnauthorizedException('Code 2FA invalide.');
    }

    const tokens = await this.sessionService.createSession(
      { id: user.id, email: user.email, globalRole: user.globalRole },
      meta,
    );
    return {
      tokens,
      user: { id: user.id, email: user.email, globalRole: user.globalRole },
    };
  }

  private buildPlainBackupCodes(): string[] {
    return Array.from({ length: BACKUP_CODES_COUNT }, () =>
      this.cryptoService.generateSecureToken(6).slice(0, 10).toUpperCase(),
    );
  }

  private async persistEnabled2FA(
    userId: string,
    plainBackupCodes: string[],
    ipAddress?: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { twoFactorEnabled: true } });
      await tx.twoFactorBackupCode.deleteMany({ where: { userId } });
      await tx.twoFactorBackupCode.createMany({
        data: plainBackupCodes.map((plain) => ({
          userId,
          codeHash: this.cryptoService.hashToken(plain),
        })),
      });
      await this.auditService.record(
        { actorId: userId, action: 'AUTH_2FA_ENABLED', targetType: 'User', targetId: userId, ipAddress },
        tx,
      );
    });
  }

  private async consumeBackupCode(userId: string, candidateCode: string): Promise<boolean> {
    const codeHash = this.cryptoService.hashToken(candidateCode.trim().toUpperCase());
    const result = await this.prisma.twoFactorBackupCode.updateMany({
      where: { userId, codeHash, usedAt: null },
      data: { usedAt: new Date() },
    });
    return result.count === 1;
  }
}
