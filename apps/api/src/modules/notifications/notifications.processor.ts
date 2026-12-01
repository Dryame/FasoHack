import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannelType, NotificationStatus } from '@prisma/client';
import { Job, Worker } from 'bullmq';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';
import { ChannelDeliveryAdapter } from './adapters/channel-delivery.adapter';
import type { NotificationJobData } from './notifications.service';

@Injectable()
export class NotificationsProcessor implements OnModuleInit, OnModuleDestroy {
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
    const { notificationId, recipientId, eventType, title, body, preferredChannel } = job.data;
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
}
