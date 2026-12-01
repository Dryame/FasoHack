import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LanguageCode, NotificationChannelType } from '@prisma/client';
import type { EnvConfig } from '../../config/env.validation';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { CryptoService } from '../../shared/crypto/crypto.service';
import type { MailerService } from '../../shared/mail/mailer.service';
import type { AuditService } from '../audit/audit.service';
import { ChannelDeliveryAdapter } from './adapters/channel-delivery.adapter';
import { NotificationsService } from './notifications.service';

describe('NotificationsService (RG46, RG47, NOT-05)', () => {
  const buildService = () => {
    const prismaMock = {
      user: { findUnique: jest.fn().mockResolvedValue({ preferredLanguage: LanguageCode.FR }) },
      userChannel: { findMany: jest.fn(), upsert: jest.fn(), update: jest.fn() },
      notificationPreference: { findMany: jest.fn(), upsert: jest.fn() },
      verificationToken: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
      notification: { create: jest.fn(), findMany: jest.fn() },
      $transaction: jest.fn(),
    } as unknown as PrismaService;

    const cryptoMock = {
      encrypt: jest.fn().mockReturnValue({ ciphertext: 'v1:enc', keyVersion: 1 }),
      blindIndex: jest.fn().mockReturnValue('hmac-hash'),
      hashToken: jest.fn().mockReturnValue('sha256-otp'),
    } as unknown as CryptoService;

    const mailerMock = { sendMail: jest.fn().mockResolvedValue(undefined) } as unknown as MailerService;
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const configMock = {
      get: jest.fn((key: keyof EnvConfig) => (key === 'NODE_ENV' ? 'test' : undefined)),
    } as unknown as ConfigService<EnvConfig, true>;

    return {
      service: new NotificationsService(prismaMock, cryptoMock, mailerMock, auditMock, configMock),
      prismaMock,
      mailerMock,
    };
  };

  it('ignore tout canal non vérifié ou sans consentement (RG46)', async () => {
    const { service, prismaMock } = buildService();
    (prismaMock.userChannel.findMany as jest.Mock).mockResolvedValue([]);
    (prismaMock.notificationPreference.findMany as jest.Mock).mockResolvedValue([]);

    const resolved = await service.resolveEligibleChannel('u1', 'ANNOUNCEMENT', NotificationChannelType.SMS);
    expect(resolved).toBeNull();
  });

  it('respecte la désactivation par canal (RG47) mais protège SECURITY_ALERT sur EMAIL', async () => {
    const { service, prismaMock } = buildService();
    (prismaMock.userChannel.findMany as jest.Mock).mockResolvedValue([
      { channel: NotificationChannelType.EMAIL, isVerified: true, consentedAt: new Date(), consentRevokedAt: null },
    ]);
    (prismaMock.notificationPreference.findMany as jest.Mock).mockResolvedValue([
      { channel: NotificationChannelType.EMAIL, enabled: false },
    ]);

    const announcementChannel = await service.resolveEligibleChannel('u1', 'ANNOUNCEMENT');
    expect(announcementChannel).toBeNull();

    const securityChannel = await service.resolveEligibleChannel('u1', 'SECURITY_ALERT');
    expect(securityChannel).toBe(NotificationChannelType.EMAIL);

    await expect(
      service.upsertPreference('u1', {
        eventType: 'SECURITY_ALERT',
        channel: NotificationChannelType.EMAIL,
        enabled: false,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('refuse l’envoi WhatsApp hors modèle pré-approuvé (NOT-05)', async () => {
    const { mailerMock } = buildService();
    const adapter = new ChannelDeliveryAdapter(mailerMock);

    await expect(
      adapter.send({
        channel: NotificationChannelType.WHATSAPP,
        destination: '+22670000000',
        eventType: 'UNAPPROVED_PROMO',
        title: 'Promo',
        body: 'Test',
      }),
    ).rejects.toThrow(/non approuvé/i);
  });
});
