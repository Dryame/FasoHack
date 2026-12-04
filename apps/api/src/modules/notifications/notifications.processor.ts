import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannelType, NotificationStatus } from '@prisma/client';
import { Job, Worker } from 'bullmq';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';
import { ChannelDeliveryAdapter } from './adapters/channel-delivery.adapter';
import type { NotificationJobData } from './notifications.service';
import {
  APPROVED_WHATSAPP_TEMPLATES,
  NotificationEventType,
} from './notifications.templates';

const FALLBACK_ORDER: readonly NotificationChannelType[] = [
  NotificationChannelType.EMAIL,
  NotificationChannelType.SMS,
  NotificationChannelType.WHATSAPP,
];

@Injectable()
export class NotificationsProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsProcessor.name);
  private worker: Worker<NotificationJobData> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly adapter: ChannelDeliveryAdapter,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  onModuleInit(): void {
    if (this.configService.get('NODE_ENV', { infer: true }) === 'test') {
      return;
    }
    this.worker = new Worker<NotificationJobData>(
      'notifications',
      async (job) => this.handleJob(job),
      {
        connection: {
          host: this.configService.get('REDIS_HOST', { infer: true }),
          port: this.configService.get('REDIS_PORT', { infer: true }),
          password: this.configService.get('REDIS_PASSWORD', { infer: true }),
          maxRetriesPerRequest: null,
        },
      },
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
  }

  async handleJob(job: Job<NotificationJobData>): Promise<void> {
    const { notificationId, recipientId, eventType, title, body, preferredChannel, language } =
      job.data;
    const channel = await this.findVerifiedChannel(recipientId, preferredChannel);
    if (!channel) {
      await this.prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.FAILED,
          errorMessage: 'Aucun canal vérifié et consenti disponible.',
        },
      });
      return;
    }

    const destination = this.crypto.decrypt(channel.identifierEncrypted, channel.keyVersion);
    try {
      await this.adapter.send({
        channel: channel.channel,
        destination,
        eventType,
        title,
        body,
        language,
      });
      await this.prisma.notification.update({
        where: { id: notificationId },
        data: {
          channel: channel.channel,
          status: NotificationStatus.SENT,
          sentAt: new Date(),
          errorMessage: null,
        },
      });
    } catch (error) {
      const attemptsMade = job.attemptsMade + 1;
      const maxAttempts = job.opts.attempts ?? 3;
      const isFinalFailure = attemptsMade >= maxAttempts;

      // §11.2 : Bascule sur un canal de secours vérifié/consenti après épuisement des tentatives
      if (isFinalFailure) {
        const fallbackChannel = await this.findFallbackChannel(
          recipientId,
          channel.channel,
          eventType,
        );
        if (fallbackChannel) {
          try {
            const fallbackDestination = this.crypto.decrypt(
              fallbackChannel.identifierEncrypted,
              fallbackChannel.keyVersion,
            );
            await this.adapter.send({
              channel: fallbackChannel.channel,
              destination: fallbackDestination,
              eventType,
              title,
              body,
              language,
            });
            await this.prisma.notification.update({
              where: { id: notificationId },
              data: {
                channel: fallbackChannel.channel,
                status: NotificationStatus.SENT,
                sentAt: new Date(),
                retryCount: attemptsMade,
                errorMessage: null,
              },
            });
            this.logger.log(
              `Notification ${notificationId} délivrée via canal de secours ${fallbackChannel.channel}.`,
            );
            return;
          } catch (fallbackError) {
            const fbMsg =
              fallbackError instanceof Error ? fallbackError.message : 'Erreur canal de secours';
            await this.prisma.notification.update({
              where: { id: notificationId },
              data: {
                status: NotificationStatus.FAILED,
                retryCount: attemptsMade,
                errorMessage: fbMsg.slice(0, 300),
              },
            });
            throw fallbackError;
          }
        }
      }

      await this.prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: isFinalFailure ? NotificationStatus.FAILED : NotificationStatus.RETRYING,
          retryCount: attemptsMade,
          errorMessage: error instanceof Error ? error.message.slice(0, 300) : 'Delivery error',
        },
      });
      throw error;
    }
  }

  private async findVerifiedChannel(
    userId: string,
    preferredChannel: NotificationChannelType | null,
  ) {
    const channels = await this.prisma.userChannel.findMany({
      where: {
        userId,
        isVerified: true,
        consentedAt: { not: null },
        consentRevokedAt: null,
      },
    });
    if (channels.length === 0) {
      return null;
    }
    if (preferredChannel) {
      const match = channels.find((c) => c.channel === preferredChannel);
      if (match) {
        return match;
      }
    }
    return channels.find((c) => c.channel === NotificationChannelType.EMAIL) ?? channels[0];
  }

  private async findFallbackChannel(
    userId: string,
    failedChannel: NotificationChannelType,
    eventType: string,
  ) {
    const [channels, prefs] = await Promise.all([
      this.prisma.userChannel.findMany({
        where: {
          userId,
          isVerified: true,
          consentedAt: { not: null },
          consentRevokedAt: null,
          channel: { not: failedChannel },
        },
      }),
      this.prisma.notificationPreference.findMany({
        where: { userId, eventType },
      }),
    ]);

    const disabled = new Set(prefs.filter((p) => !p.enabled).map((p) => p.channel));
    if (eventType === 'SECURITY_ALERT') {
      disabled.delete(NotificationChannelType.EMAIL);
    }

    const eligible = channels.filter((c) => {
      if (disabled.has(c.channel)) {
        return false;
      }
      if (
        c.channel === NotificationChannelType.WHATSAPP &&
        !APPROVED_WHATSAPP_TEMPLATES.has(eventType as NotificationEventType)
      ) {
        return false;
      }
      return true;
    });

    for (const candidateType of FALLBACK_ORDER) {
      const match = eligible.find((c) => c.channel === candidateType);
      if (match) {
        return match;
      }
    }
    return eligible[0] ?? null;
  }
}
