import { UnauthorizedException } from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { authenticator } from 'otplib';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { CryptoService } from '../crypto/crypto.service';
import { StepUpAuthService } from './step-up-auth.service';

describe('StepUpAuthService (§7.4)', () => {
  const buildService = async () => {
    const secret = authenticator.generateSecret();
    const passwordHash = await argon2.hash('FasoHack#2026Strong!');
    const prismaMock = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u-1',
          status: UserStatus.ACTIVE,
          deletedAt: null,
          passwordHash,
          twoFactorEnabled: true,
          twoFactorSecretEncrypted: 'enc-secret',
          twoFactorKeyVersion: 1,
        }),
      },
    } as unknown as PrismaService;
    const cryptoMock = {
      decrypt: jest.fn().mockReturnValue(secret),
    } as unknown as CryptoService;

    return { service: new StepUpAuthService(prismaMock, cryptoMock), secret };
  };

  it('valide une confirmation par code TOTP valide ou mot de passe actuel', async () => {
    const { service, secret } = await buildService();
    const token = authenticator.generate(secret);
    await expect(service.assertConfirmed('u-1', { totpCode: token })).resolves.toBeUndefined();
    await expect(
      service.assertConfirmed('u-1', { currentPassword: 'FasoHack#2026Strong!' }),
    ).resolves.toBeUndefined();
  });

  it('refuse une action critique sans secret ou avec un secret erroné', async () => {
    const { service } = await buildService();
    await expect(service.assertConfirmed('u-1', {})).rejects.toThrow(UnauthorizedException);
    await expect(service.assertConfirmed('u-1', { totpCode: '000000' })).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(service.assertConfirmed('u-1', { currentPassword: 'wrong' })).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
