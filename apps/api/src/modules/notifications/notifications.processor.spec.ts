import { ConfigService } from '@nestjs/config';
import { LanguageCode, NotificationChannelType, NotificationStatus } from '@prisma/client';
import type { Job } from 'bullmq';
import type { EnvConfig } from '../../config/env.validation';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { CryptoService } from '../../shared/crypto/crypto.service';
import type { ChannelDeliveryAdapter } from './adapters/channel-delivery.adapter';
import { NotificationsProcessor } from './notifications.processor';
import type { NotificationJobData } from './notifications.service';

describe('NotificationsProcessor (§11.2 canal de secours)', () => {
  it('bascule sur un canal de secours vérifié après épuisement des tentatives', async () => {
    const prismaMock = {
      userChannel: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            {
              channel: NotificationChannelType.SMS,
              identifierEncrypted: 'enc-sms',
              keyVersion: 1,
            },
          ])
          .mockResolvedValueOnce([
            {
              channel: NotificationChannelType.EMAIL,
              identifierEncrypted: 'enc-email',
              keyVersion: 1,
            },
          ]),
      },
      notificationPreference: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      notification: {
        update: jest.fn().mockResolvedValue(undefined),
      },
    } as unknown as PrismaService;

    const cryptoMock = {
      decrypt: jest.fn((cipher: string) =>
        cipher === 'enc-sms' ? '+22670000001' : 'participant@fasohack.bf',
      ),
    } as unknown as CryptoService;

    const adapterMock = {
      send: jest
        .fn()
        .mockRejectedValueOnce(new Error('SMS timeout'))
        .mockResolvedValueOnce(undefined),
    } as unknown as ChannelDeliveryAdapter;

    const configMock = {
      get: jest.fn((key: keyof EnvConfig) => (key === 'NODE_ENV' ? 'test' : undefined)),
    } as unknown as ConfigService<EnvConfig, true>;

    const processor = new NotificationsProcessor(prismaMock, cryptoMock, adapterMock, configMock);

    const job = {
      attemptsMade: 2,
      opts: { attempts: 3 },
      data: {
        notificationId: 'notif-1',
        recipientId: 'user-1',
        eventType: 'MILESTONE_REMINDER',
        title: 'Rappel',
        body: 'Échéance',
        preferredChannel: NotificationChannelType.SMS,
        language: LanguageCode.FR,
      },
    } as unknown as Job<NotificationJobData>;

    await expect(processor.handleJob(job)).resolves.toBeUndefined();

    expect(adapterMock.send).toHaveBeenCalledTimes(2);
    expect(prismaMock.notification.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'notif-1' },
        data: expect.objectContaining({
          channel: NotificationChannelType.EMAIL,
          status: NotificationStatus.SENT,
          errorMessage: null,
        }),
      }),
    );
  });
});
