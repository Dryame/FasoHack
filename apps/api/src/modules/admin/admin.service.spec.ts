import {
  GlobalRole,
  HackathonStatus,
  ParticipationStatus,
  TeamMemberStatus,
  UserStatus,
} from '@prisma/client';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../../config/env.validation';
import type { CryptoService } from '../../shared/crypto/crypto.service';
import type { MailerService } from '../../shared/mail/mailer.service';
import type { NotificationsService } from '../notifications/notifications.service';
import { AdminService } from './admin.service';

describe('AdminService (RG08, RG67, RG68, RG72)', () => {
  const buildService = () => {
    const txMock = {
      user: { update: jest.fn().mockResolvedValue({ id: 'u-1', status: UserStatus.SUSPENDED }) },
      session: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
      contextualRole: { findUnique: jest.fn().mockResolvedValue({ id: 'role-owner' }) },
      teamMember: {
        findMany: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(),
      },
      participation: { count: jest.fn().mockResolvedValue(0) },
      team: { update: jest.fn() },
    };

    const prismaMock = {
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      user: { findUnique: jest.fn() },
      hackathon: { findFirst: jest.fn(), update: jest.fn() },
      participationMember: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const notificationsMock = {
      enqueueNotification: jest.fn().mockResolvedValue(undefined),
    } as unknown as NotificationsService;

    return {
      service: new AdminService(prismaMock, auditMock, notificationsMock),
      prismaMock,
      txMock,
      auditMock,
    };
  };

  it('suspend un hackathon sans modifier son statut métier et trace l’action (RG67)', async () => {
    const { service, prismaMock, auditMock } = buildService();
    (prismaMock.hackathon.findFirst as jest.Mock).mockResolvedValue({
      id: 'h-1',
      organizationId: 'org-1',
      status: HackathonStatus.IN_PROGRESS,
    });
    (prismaMock.hackathon.update as jest.Mock).mockResolvedValue({
      id: 'h-1',
      status: HackathonStatus.IN_PROGRESS,
      isSuspended: true,
    });

    const res = await service.suspendHackathon('sa-1', 'h-1', { reason: 'Contenu non conforme' });
    expect(res.status).toBe(HackathonStatus.IN_PROGRESS);
    expect(res.isSuspended).toBe(true);
    expect(auditMock.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'HACKATHON_SUSPENDED', reason: 'Contenu non conforme' }),
    );
  });

  it('révoque les sessions et transfère automatiquement la propriété au plus ancien admin d’équipe (RG68 / RG72)', async () => {
    const { service, prismaMock, txMock } = buildService();
    (prismaMock.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'u-owner',
      globalRole: GlobalRole.USER,
      deletedAt: null,
    });
    txMock.teamMember.findMany
      .mockResolvedValueOnce([{ id: 'tm-owner', teamId: 'team-1' }])
      .mockResolvedValueOnce([
        { id: 'tm-member-old', contextualRole: { code: 'TEAM_MEMBER' } },
        { id: 'tm-admin', contextualRole: { code: 'TEAM_ADMIN' } },
      ]);

    await service.suspendUser('sa-1', 'u-owner', { reason: 'Abus signalé et confirmé' });

    expect(txMock.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u-owner', revokedAt: null } }),
    );
    expect(txMock.teamMember.update).toHaveBeenCalledWith({
      where: { id: 'tm-admin' },
      data: { isOwner: true, contextualRoleId: 'role-owner' },
    });
  });

  it('suspend l’équipe sans successeur si elle possède une participation active (RG72)', async () => {
    const { service, prismaMock, txMock } = buildService();
    (prismaMock.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'u-solo',
      globalRole: GlobalRole.USER,
      deletedAt: null,
    });
    txMock.teamMember.findMany
      .mockResolvedValueOnce([{ id: 'tm-solo', teamId: 'team-solo' }])
      .mockResolvedValueOnce([]);
    txMock.participation.count.mockResolvedValue(1);

    await service.suspendUser('sa-1', 'u-solo', { reason: 'Suspension de test' });

    expect(txMock.team.update).toHaveBeenCalledWith({
      where: { id: 'team-solo' },
      data: { isSuspended: true },
    });
    expect(ParticipationStatus.REGISTERED).toBe('REGISTERED');
    expect(TeamMemberStatus.REMOVED).toBe('REMOVED');
  });

  it('ré-chiffre les canaux et secrets 2FA obsolètes lors de la rotation de clés AES-256-GCM (ADM-02)', async () => {
    const txMock = {
      userChannel: { update: jest.fn().mockResolvedValue(undefined) },
      user: { update: jest.fn().mockResolvedValue(undefined) },
    };
    const prismaMock = {
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      userChannel: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'ch-1', identifierEncrypted: 'v1:old', keyVersion: 1 }]),
      },
      user: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'u-1', twoFactorSecretEncrypted: 'v1:sec', twoFactorKeyVersion: 1 }]),
      },
    } as unknown as PrismaService;
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const notificationsMock = {} as unknown as NotificationsService;
    const cryptoMock = {
      decrypt: jest.fn().mockReturnValue('plain-value'),
      encrypt: jest.fn().mockReturnValue({ ciphertext: 'v2:new', keyVersion: 2 }),
    } as unknown as CryptoService;
    const configMock = {
      get: jest.fn((key: keyof EnvConfig) =>
        key === 'NODE_ENV' ? 'test' : key === 'ENCRYPTION_KEY_VERSION' ? 2 : undefined,
      ),
    } as unknown as ConfigService<EnvConfig, true>;

    const service = new AdminService(
      prismaMock,
      auditMock,
      notificationsMock,
      cryptoMock,
      undefined,
      configMock,
    );
    const result = await service.rotateEncryptionKeys('sa-1');
    expect(result).toEqual({
      targetVersion: 2,
      rotatedChannels: 1,
      rotatedTwoFactorSecrets: 1,
    });
    expect(txMock.userChannel.update).toHaveBeenCalledWith({
      where: { id: 'ch-1' },
      data: { identifierEncrypted: 'v2:new', keyVersion: 2 },
    });
  });

  it('force la réinitialisation du mot de passe et révoque les sessions actives (ADM-06)', async () => {
    const txMock = {
      verificationToken: { create: jest.fn().mockResolvedValue(undefined) },
      session: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const prismaMock = {
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u-2',
          email: 'user@fasohack.bf',
          globalRole: GlobalRole.USER,
          deletedAt: null,
        }),
      },
    } as unknown as PrismaService;
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const notificationsMock = {} as unknown as NotificationsService;
    const cryptoMock = {
      generateSecureToken: jest.fn().mockReturnValue('raw-tok'),
      hashToken: jest.fn().mockReturnValue('hash-tok'),
    } as unknown as CryptoService;
    const mailerMock = { sendMail: jest.fn().mockResolvedValue(undefined) } as unknown as MailerService;

    const service = new AdminService(
      prismaMock,
      auditMock,
      notificationsMock,
      cryptoMock,
      mailerMock,
    );
    const res = await service.forceUserPasswordReset('sa-1', 'u-2');
    expect(res.message).toContain('réinitialisation');
    expect(txMock.session.updateMany).toHaveBeenCalled();
    expect(mailerMock.sendMail).toHaveBeenCalled();
  });
});
