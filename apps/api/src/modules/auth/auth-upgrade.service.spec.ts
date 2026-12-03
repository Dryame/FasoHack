import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { GlobalRole, UserStatus } from '@prisma/client';
import { authenticator } from 'otplib';
import type { EnvConfig } from '../../config/env.validation';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { CryptoService } from '../../shared/crypto/crypto.service';
import type { MailerService } from '../../shared/mail/mailer.service';
import type { AuditService } from '../audit/audit.service';
import { AuthService } from './auth.service';
import type { SessionService } from './session.service';

describe('AuthService.upgradeToClientAdmin (§16.1 #6)', () => {
  const buildService = () => {
    const secret = authenticator.generateSecret();
    const txMock = {
      user: { update: jest.fn().mockResolvedValue({ id: 'u-1' }) },
      session: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const prismaMock = {
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      user: { findUnique: jest.fn() },
    } as unknown as PrismaService;
    const cryptoMock = { decrypt: jest.fn().mockReturnValue(secret) } as unknown as CryptoService;
    const mailerMock = {} as unknown as MailerService;
    const sessionMock = {
      createSession: jest.fn().mockResolvedValue({
        accessToken: 'acc',
        refreshToken: 'ref',
        csrfToken: 'csrf',
        user: { id: 'u-1', email: 'u@faso.bf', globalRole: GlobalRole.CLIENT_ADMIN },
      }),
    } as unknown as SessionService;
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const configMock = { get: jest.fn().mockReturnValue('http://localhost:3000') } as unknown as ConfigService<EnvConfig, true>;

    return {
      service: new AuthService(prismaMock, cryptoMock, mailerMock, sessionMock, auditMock, configMock),
      prismaMock,
      txMock,
      auditMock,
      secret,
    };
  };

  it('refuse le passage à client_admin tant que le 2FA n’est pas activé (RG04)', async () => {
    const { service, prismaMock } = buildService();
    (prismaMock.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'u-1',
      email: 'u@faso.bf',
      globalRole: GlobalRole.USER,
      status: UserStatus.ACTIVE,
      deletedAt: null,
      twoFactorEnabled: false,
      twoFactorSecretEncrypted: null,
    });

    await expect(service.upgradeToClientAdmin('u-1', '123456', {})).rejects.toThrow(BadRequestException);
  });

  it('promeut un user avec 2FA actif + code TOTP valide et journalise l’action', async () => {
    const { service, prismaMock, txMock, auditMock, secret } = buildService();
    (prismaMock.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'u-1',
      email: 'u@faso.bf',
      globalRole: GlobalRole.USER,
      status: UserStatus.ACTIVE,
      deletedAt: null,
      twoFactorEnabled: true,
      twoFactorSecretEncrypted: 'enc',
      twoFactorKeyVersion: 1,
    });

    const validCode = authenticator.generate(secret);
    const result = await service.upgradeToClientAdmin('u-1', validCode, { ipAddress: '127.0.0.1' });

    expect(result.user.globalRole).toBe(GlobalRole.CLIENT_ADMIN);
    expect(txMock.user.update).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: { globalRole: GlobalRole.CLIENT_ADMIN },
    });
    expect(auditMock.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ACCOUNT_UPGRADED_CLIENT_ADMIN' }),
      txMock,
    );
    await expect(service.upgradeToClientAdmin('u-1', '000000', {})).rejects.toThrow(UnauthorizedException);
  });
});
