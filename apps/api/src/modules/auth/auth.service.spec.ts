import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GlobalRole, LanguageCode, UserStatus, type User } from '@prisma/client';
import * as argon2 from 'argon2';
import type { EnvConfig } from '../../config/env.validation';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { CryptoService } from '../../shared/crypto/crypto.service';
import type { MailerService } from '../../shared/mail/mailer.service';
import type { AuditService } from '../audit/audit.service';
import { AuthService } from './auth.service';
import type { SessionService } from './session.service';

describe('AuthService (AUT-06 lockout & RG04 2FA)', () => {
  const mockUserUpdate = jest.fn();
  const mockUserFindUnique = jest.fn();
  const mockAuditRecord = jest.fn();
  const mockCreateSession = jest.fn();
  const mockIssueChallenge = jest.fn();

  const prismaMock = {
    user: { findUnique: mockUserFindUnique, update: mockUserUpdate },
  } as unknown as PrismaService;

  const cryptoMock = {
    blindIndex: jest.fn((v: string) => `hmac_${v}`),
  } as unknown as CryptoService;

  const sessionMock = {
    createSession: mockCreateSession,
    issueChallengeToken: mockIssueChallenge,
  } as unknown as SessionService;

  const auditMock = { record: mockAuditRecord } as unknown as AuditService;
  const mailerMock = { sendMail: jest.fn() } as unknown as MailerService;
  const configMock = { get: jest.fn(() => 'http://localhost:3000') } as unknown as ConfigService<EnvConfig, true>;

  const authService = new AuthService(
    prismaMock,
    cryptoMock,
    mailerMock,
    sessionMock,
    auditMock,
    configMock,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('verrouille le compte après 5 échecs de connexion (AUT-06)', async () => {
    const passwordHash = await argon2.hash('ValidPass123!', { type: argon2.argon2id });
    const fakeUser: User = {
      id: 'u-1',
      email: 'user@fasohack.bf',
      emailHash: 'hmac_user@fasohack.bf',
      passwordHash,
      globalRole: GlobalRole.USER,
      status: UserStatus.ACTIVE,
      twoFactorEnabled: false,
      twoFactorSecretEncrypted: null,
      twoFactorKeyVersion: 1,
      failedLoginAttempts: 4,
      lockedUntil: null,
      preferredLanguage: LanguageCode.FR,
      termsAcceptedAt: new Date(),
      privacyAcceptedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };
    mockUserFindUnique.mockResolvedValue(fakeUser);

    await expect(
      authService.login({ email: 'user@fasohack.bf', password: 'WrongPassword!' }, {}),
    ).rejects.toThrow(UnauthorizedException);

    expect(mockUserUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ failedLoginAttempts: 5 }),
      }),
    );
    expect(mockAuditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_ACCOUNT_LOCKED' }),
    );
  });

  it('émet un challenge TWO_FACTOR_SETUP_REQUIRED pour un CLIENT_ADMIN sans 2FA (RG04)', async () => {
    const passwordHash = await argon2.hash('ValidPass123!', { type: argon2.argon2id });
    mockUserFindUnique.mockResolvedValue({
      id: 'u-admin',
      email: 'admin@fasohack.bf',
      emailHash: 'hmac_admin@fasohack.bf',
      passwordHash,
      globalRole: GlobalRole.CLIENT_ADMIN,
      status: UserStatus.ACTIVE,
      twoFactorEnabled: false,
      twoFactorSecretEncrypted: null,
      twoFactorKeyVersion: 1,
      failedLoginAttempts: 0,
      lockedUntil: null,
      preferredLanguage: LanguageCode.FR,
      termsAcceptedAt: new Date(),
      privacyAcceptedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    });
    mockIssueChallenge.mockReturnValue('challenge-jwt');

    const result = await authService.login({ email: 'admin@fasohack.bf', password: 'ValidPass123!' }, {});
    expect(result.status).toBe('TWO_FACTOR_SETUP_REQUIRED');
    expect(result.challengeToken).toBe('challenge-jwt');
  });
});
