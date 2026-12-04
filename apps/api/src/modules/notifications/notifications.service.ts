import { randomInt, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LanguageCode,
  NotificationChannelType,
  NotificationStatus,
  TokenPurpose,
} from '@prisma/client';
import { Queue } from 'bullmq';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';
import { MailerService } from '../../shared/mail/mailer.service';
import { AuditService } from '../audit/audit.service';
import {
  RegisterChannelDto,
  UpdateProfileDto,
  UpsertOpportunityAlertDto,
  UpsertPreferenceDto,
  VerifyChannelDto,
} from './dto/notifications.dto';
import { renderNotificationTemplate } from './notifications.templates';

export interface NotificationJobData {
  notificationId: string;
  recipientId: string;
  eventType: string;
  title: string;
  body: string;
  preferredChannel: NotificationChannelType | null;
  language?: LanguageCode;
}

const THREE_ATTEMPTS = 3;
const INITIAL_RETRY_BACKOFF_MS = 60_000;
const CHANNEL_OTP_TTL_MS = 15 * 60 * 1000;

@Injectable()
export class NotificationsService implements OnModuleDestroy {
  private readonly queue: Queue<NotificationJobData> | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly mailer: MailerService,
    private readonly audit: AuditService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    const isTest = configService.get('NODE_ENV', { infer: true }) === 'test';
    this.queue = isTest
      ? null
      : new Queue<NotificationJobData>('notifications', {
          connection: {
            host: configService.get('REDIS_HOST', { infer: true }),
            port: configService.get('REDIS_PORT', { infer: true }),
            password: configService.get('REDIS_PASSWORD', { infer: true }),
            maxRetriesPerRequest: null,
          },
          defaultJobOptions: {
            attempts: THREE_ATTEMPTS,
            backoff: { type: 'exponential', delay: INITIAL_RETRY_BACKOFF_MS },
            removeOnComplete: 500,
            removeOnFail: 1000,
          },
        });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.queue) {
      await this.queue.close();
    }
  }

  // PRO-01 / PRO-02 / PRO-05 : Profil personnel & langue préférée
  async getMyProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        globalRole: true,
        preferredLanguage: true,
        twoFactorEnabled: true,
        profile: true,
      },
    });
    if (!user) {
      throw new NotFoundException('Profil introuvable.');
    }
    return user;
  }

  async updateMyProfile(userId: string, dto: UpdateProfileDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.preferredLanguage) {
        await tx.user.update({
          where: { id: userId },
          data: { preferredLanguage: dto.preferredLanguage },
        });
      }

      const existing = await tx.profile.findUnique({ where: { userId } });
      if (!existing) {
        throw new NotFoundException('Profil introuvable.');
      }

      return tx.profile.update({
        where: { userId },
        data: {
          firstName: dto.firstName?.trim() ?? existing.firstName,
          lastName: dto.lastName?.trim() ?? existing.lastName,
          profileType: dto.profileType ?? existing.profileType,
          institution: dto.institution !== undefined ? dto.institution.trim() : existing.institution,
          city: dto.city !== undefined ? dto.city.trim() : existing.city,
          bio: dto.bio !== undefined ? dto.bio.trim() : existing.bio,
          avatarUrl: dto.avatarUrl !== undefined ? dto.avatarUrl : existing.avatarUrl,
          isPubliclyVisible: dto.isPubliclyVisible ?? existing.isPubliclyVisible,
        },
      });
    });
  }

  // PRO-06 : Historique de participation de l'utilisateur connecté
  async getMyParticipationHistory(userId: string) {
    return this.prisma.participationMember.findMany({
      where: { userId },
      include: {
        hackathon: {
          select: {
            id: true,
            slug: true,
            status: true,
            resultsPublished: true,
            translations: true,
          },
        },
        participation: {
          select: {
            id: true,
            status: true,
            submissionStatus: true,
            team: { select: { id: true, name: true } },
            laureates: {
              where: { deletedAt: null },
              include: { prize: { include: { translations: true } } },
            },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });
  }

  // PRO-03 / §9.5 / RG46 : Enregistrement chiffré (AES-256-GCM + HMAC) d'un canal + OTP
  async registerChannel(userId: string, dto: RegisterChannelDto) {
    const normalized = dto.identifier.trim().toLowerCase();
    const encrypted = this.crypto.encrypt(normalized);
    const identifierHash = this.crypto.blindIndex(normalized);

    await this.prisma.userChannel.upsert({
      where: { userId_channel: { userId, channel: dto.channel } },
      update: {
        identifierEncrypted: encrypted.ciphertext,
        identifierHash,
        keyVersion: encrypted.keyVersion,
        isVerified: false,
        consentedAt: null,
        consentRevokedAt: null,
      },
      create: {
        userId,
        channel: dto.channel,
        identifierEncrypted: encrypted.ciphertext,
        identifierHash,
        keyVersion: encrypted.keyVersion,
        isVerified: false,
      },
    });

    const otpCode = String(randomInt(100000, 999999));
    await this.prisma.verificationToken.create({
      data: {
        userId,
        purpose: TokenPurpose.CHANNEL_VERIFICATION,
        tokenHash: this.crypto.hashToken(`${dto.channel}:${otpCode}`),
        targetChannel: dto.channel,
        expiresAt: new Date(Date.now() + CHANNEL_OTP_TTL_MS),
      },
    });

    if (dto.channel === NotificationChannelType.EMAIL) {
      await this.mailer.sendMail({
        to: normalized,
        subject: 'Code de vérification FasoHack',
        text: `Votre code de vérification du canal est : ${otpCode}`,
      });
    }

    return { channel: dto.channel, verificationSent: true };
  }

  // PRO-03 / RG46 / TRA-09 : Vérification OTP et recueil explicite du consentement
  async verifyChannel(userId: string, dto: VerifyChannelDto, ipAddress?: string) {
    if (!dto.consentAccepted) {
      throw new BadRequestException('RG46: Le consentement explicite est obligatoire.');
    }

    const tokenHash = this.crypto.hashToken(`${dto.channel}:${dto.code.trim()}`);
    const token = await this.prisma.verificationToken.findFirst({
      where: {
        userId,
        purpose: TokenPurpose.CHANNEL_VERIFICATION,
        targetChannel: dto.channel,
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!token) {
      throw new BadRequestException('Code de vérification invalide ou expiré.');
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.update({ where: { id: token.id }, data: { usedAt: now } });
      return tx.userChannel.update({
        where: { userId_channel: { userId, channel: dto.channel } },
        data: {
          isVerified: true,
          consentedAt: now,
          consentRevokedAt: null,
        },
        select: {
          id: true,
          channel: true,
          isVerified: true,
          consentedAt: true,
        },
      });
    });

    await this.audit.record({
      actorId: userId,
      action: 'NOTIFICATION_CHANNEL_VERIFIED',
      targetType: 'UserChannel',
      targetId: updated.id,
      metadata: { channel: dto.channel },
      ipAddress,
    });

    return updated;
  }

  async revokeChannelConsent(userId: string, channel: NotificationChannelType) {
    return this.prisma.userChannel.update({
      where: { userId_channel: { userId, channel } },
      data: { consentRevokedAt: new Date(), isVerified: false },
      select: { id: true, channel: true, consentRevokedAt: true },
    });
  }

  // PRO-04 / RG47 : Préférences de notification (alertes sécurité e-mail non désactivables)
  async upsertPreference(userId: string, dto: UpsertPreferenceDto) {
    if (
      dto.eventType === 'SECURITY_ALERT' &&
      dto.channel === NotificationChannelType.EMAIL &&
      !dto.enabled
    ) {
      throw new BadRequestException(
        'Les alertes de sécurité par e-mail restent obligatoirement actives.',
      );
    }

    return this.prisma.notificationPreference.upsert({
      where: {
        userId_eventType_channel: {
          userId,
          eventType: dto.eventType,
          channel: dto.channel,
        },
      },
      update: { enabled: dto.enabled },
      create: {
        userId,
        eventType: dto.eventType,
        channel: dto.channel,
        enabled: dto.enabled,
      },
    });
  }

  async listMyChannelsAndPreferences(userId: string) {
    const [channels, preferences] = await Promise.all([
      this.prisma.userChannel.findMany({
        where: { userId },
        select: {
          id: true,
          channel: true,
          isVerified: true,
          consentedAt: true,
          consentRevokedAt: true,
        },
      }),
      this.prisma.notificationPreference.findMany({ where: { userId } }),
    ]);
    return { channels, preferences };
  }

  // NOT-06 : Abonnement aux alertes d'opportunités
  async upsertOpportunityAlert(userId: string, dto: UpsertOpportunityAlertDto) {
    const existing = await this.prisma.opportunityAlertSubscription.findFirst({
      where: { userId },
    });
    if (existing) {
      return this.prisma.opportunityAlertSubscription.update({
        where: { id: existing.id },
        data: {
          themes: dto.themes,
          cities: dto.cities,
          allowedProfiles: dto.allowedProfiles,
          locationModes: dto.locationModes,
          isActive: dto.isActive,
        },
      });
    }
    return this.prisma.opportunityAlertSubscription.create({
      data: {
        userId,
        themes: dto.themes,
        cities: dto.cities,
        allowedProfiles: dto.allowedProfiles,
        locationModes: dto.locationModes,
        isActive: dto.isActive,
      },
    });
  }

  // NOT-01 / NOT-08 / RG46 / RG47 : Envoi asynchrone respectant vérification + consentement + préférences
  async enqueueNotification(
    recipientId: string,
    eventType: string,
    preferredChannel?: NotificationChannelType,
    customDetail?: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: recipientId },
      select: { preferredLanguage: true },
    });
    const language = user?.preferredLanguage ?? LanguageCode.FR;
    const rendered = renderNotificationTemplate(eventType, language, customDetail);

    const eligibleChannel = await this.resolveEligibleChannel(
      recipientId,
      eventType,
      preferredChannel,
    );

    const notification = await this.prisma.notification.create({
      data: {
        recipientId,
        eventType,
        title: rendered.title,
        body: rendered.body,
        language,
        channel: eligibleChannel,
        status: eligibleChannel ? NotificationStatus.PENDING : NotificationStatus.SENT,
        sentAt: eligibleChannel ? null : new Date(),
      },
    });

    if (eligibleChannel && this.queue) {
      await this.queue.add('deliver', {
        notificationId: notification.id,
        recipientId,
        eventType,
        title: rendered.title,
        body: rendered.body,
        preferredChannel: eligibleChannel,
        language,
      });
    }

    return notification;
  }

  // NOT-06 : Déclenchement d'alertes pour les abonnés lors de la publication d'un hackathon
  async dispatchOpportunityAlertsForHackathon(hackathonId: string): Promise<number> {
    const hackathon = await this.prisma.hackathon.findUnique({
      where: { id: hackathonId },
      include: { translations: true },
    });
    if (!hackathon) {
      return 0;
    }

    const subs = await this.prisma.opportunityAlertSubscription.findMany({
      where: { isActive: true },
    });

    let sent = 0;
    for (const sub of subs) {
      const profileMatch =
        sub.allowedProfiles.length === 0 ||
        sub.allowedProfiles.some((p) => hackathon.allowedProfiles.includes(p));
      const modeMatch =
        sub.locationModes.length === 0 || sub.locationModes.includes(hackathon.locationMode);
      const cityMatch =
        sub.cities.length === 0 ||
        (hackathon.location !== null &&
          sub.cities.some((c) => hackathon.location!.toLowerCase().includes(c.toLowerCase())));

      if (profileMatch && modeMatch && cityMatch) {
        const title = hackathon.translations[0]?.title ?? hackathon.slug;
        await this.enqueueNotification(sub.userId, 'NEW_OPPORTUNITY', undefined, `(${title})`);
        sent += 1;
      }
    }
    return sent;
  }

  // NOT-08 : Centre de notifications in-app
  async listInbox(userId: string) {
    return this.prisma.notification.findMany({
      where: { recipientId: userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markAsRead(userId: string, notificationId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, recipientId: userId },
    });
    if (!existing) {
      throw new NotFoundException('Notification introuvable.');
    }
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: existing.readAt ?? new Date() },
    });
  }

  async resolveEligibleChannel(
    userId: string,
    eventType: string,
    preferredChannel?: NotificationChannelType,
  ): Promise<NotificationChannelType | null> {
    const [channels, prefs] = await Promise.all([
      this.prisma.userChannel.findMany({
        where: {
          userId,
          isVerified: true,
          consentedAt: { not: null },
          consentRevokedAt: null,
        },
      }),
      this.prisma.notificationPreference.findMany({
        where: { userId, eventType },
      }),
    ]);

    const disabledChannels = new Set(prefs.filter((p) => !p.enabled).map((p) => p.channel));
    if (eventType === 'SECURITY_ALERT') {
      disabledChannels.delete(NotificationChannelType.EMAIL);
    }

    const candidates = channels.filter((c) => !disabledChannels.has(c.channel));
    if (candidates.length === 0) {
      return null;
    }

    if (preferredChannel) {
      const exact = candidates.find((c) => c.channel === preferredChannel);
      if (exact) {
        return exact.channel;
      }
    }

    const emailFirst = candidates.find((c) => c.channel === NotificationChannelType.EMAIL);
    return emailFirst?.channel ?? candidates[0].channel;
  }

  // PRO-04 : Lien et jeton HMAC de désinscription en un clic
  buildUnsubscribeSignature(
    userId: string,
    eventType: string,
    channel: NotificationChannelType,
  ): string {
    return this.crypto.blindIndex(`UNSUB:${userId}:${eventType}:${channel}`);
  }

  verifyUnsubscribeSignature(
    userId: string,
    eventType: string,
    channel: NotificationChannelType,
    signature: string,
  ): boolean {
    const expected = this.buildUnsubscribeSignature(userId, eventType, channel);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async unsubscribeOneClick(
    userId: string,
    eventType: string,
    channel: NotificationChannelType,
    signature: string,
    ipAddress?: string,
  ) {
    if (!eventType || !signature || !this.verifyUnsubscribeSignature(userId, eventType, channel, signature)) {
      throw new BadRequestException('Lien de désinscription invalide ou altéré.');
    }
    if (eventType === 'SECURITY_ALERT' && channel === NotificationChannelType.EMAIL) {
      throw new BadRequestException('RG46: Les alertes de sécurité par e-mail restent obligatoires.');
    }

    await this.prisma.notificationPreference.upsert({
      where: {
        userId_eventType_channel: {
          userId,
          eventType,
          channel,
        },
      },
      update: { enabled: false },
      create: {
        userId,
        channel,
        eventType,
        enabled: false,
      },
    });

    await this.audit.record({
      actorId: userId,
      action: 'NOTIFICATION_UNSUBSCRIBED_ONE_CLICK',
      targetType: 'NotificationPreference',
      targetId: `${channel}:${eventType}`,
      ipAddress,
    });

    return {
      unsubscribed: true,
      channel,
      eventType,
      message: 'Vous avez été désinscrit(e) de cette catégorie de notification.',
    };
  }
}
