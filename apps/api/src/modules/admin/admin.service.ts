import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GlobalRole,
  HackathonStatus,
  NotificationChannelType,
  NotificationStatus,
  OrganizationStatus,
  ParticipationStatus,
  Prisma,
  SubmissionStatus,
  TeamMemberStatus,
  TokenPurpose,
  UserStatus,
} from '@prisma/client';
import { Queue } from 'bullmq';
import { PlatformTelemetryService } from '../../common/telemetry/platform-telemetry.service';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';
import { MailerService } from '../../shared/mail/mailer.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AuditLogsQueryDto,
  CreateContentReportDto,
  HandleContentReportDto,
  HandleFeedbackDto,
  MaintenanceModeDto,
  PlatformBoundsDto,
  RecordBackupStatusDto,
  RecordUxTelemetryDto,
  SubmitFeedbackDto,
  SuspensionDto,
} from './dto/admin.dto';

const ACTIVE_PARTICIPATION_STATUSES: readonly ParticipationStatus[] = [
  ParticipationStatus.REGISTERED,
  ParticipationStatus.WAITLISTED,
  ParticipationStatus.ACCEPTED,
];

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const FEEDBACK_KEY_PREFIX = 'feedback:';

export interface FeedbackEntry {
  id: string;
  userId: string;
  category: string;
  message: string;
  status: 'NEW' | 'REVIEWED' | 'RESOLVED';
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class AdminService implements OnModuleDestroy {
  private readonly notificationsQueue: Queue | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly crypto?: CryptoService,
    @Optional() private readonly mailer?: MailerService,
    @Optional() private readonly configService?: ConfigService<EnvConfig, true>,
    @Optional() private readonly telemetry?: PlatformTelemetryService,
  ) {
    const nodeEnv = configService?.get('NODE_ENV', { infer: true }) ?? 'test';
    if (nodeEnv !== 'test' && configService) {
      this.notificationsQueue = new Queue('notifications', {
        connection: {
          host: configService.get('REDIS_HOST', { infer: true }),
          port: configService.get('REDIS_PORT', { infer: true }),
          password: configService.get('REDIS_PASSWORD', { infer: true }),
          maxRetriesPerRequest: null,
        },
      });
    } else {
      this.notificationsQueue = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.notificationsQueue) {
      await this.notificationsQueue.close().catch(() => undefined);
    }
  }

  // ADM-05 / RG08 / RG09 / RG67 : Suspension / levée d'organisation
  async suspendOrganization(
    actorId: string,
    organizationId: string,
    dto: SuspensionDto,
    ipAddress?: string,
  ) {
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId } });
    if (!org) {
      throw new NotFoundException('Organisation introuvable.');
    }

    const updated = await this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        status: OrganizationStatus.SUSPENDED,
        suspensionReason: dto.reason.trim(),
        suspendedAt: new Date(),
      },
    });

    await this.audit.record({
      actorId,
      action: 'ORGANIZATION_SUSPENDED',
      targetType: 'Organization',
      targetId: organizationId,
      organizationId,
      reason: dto.reason.trim(),
      ipAddress,
    });

    return updated;
  }

  async unsuspendOrganization(actorId: string, organizationId: string, ipAddress?: string) {
    const updated = await this.prisma.organization.update({
      where: { id: organizationId },
      data: { status: OrganizationStatus.ACTIVE, suspensionReason: null, suspendedAt: null },
    });
    await this.audit.record({
      actorId,
      action: 'ORGANIZATION_UNSUSPENDED',
      targetType: 'Organization',
      targetId: organizationId,
      organizationId,
      ipAddress,
    });
    return updated;
  }

  // ADM-05 / RG67 : Suspension d'un hackathon sans modifier son statut métier + notification aux participants
  async suspendHackathon(
    actorId: string,
    hackathonId: string,
    dto: SuspensionDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }

    const updated = await this.prisma.hackathon.update({
      where: { id: hackathonId },
      data: {
        isSuspended: true,
        suspensionReason: dto.reason.trim(),
        suspendedAt: new Date(),
      },
    });

    await this.audit.record({
      actorId,
      action: 'HACKATHON_SUSPENDED',
      targetType: 'Hackathon',
      targetId: hackathonId,
      organizationId: hackathon.organizationId,
      reason: dto.reason.trim(),
      ipAddress,
    });

    const participantUsers = await this.prisma.participationMember.findMany({
      where: {
        hackathonId,
        leftAt: null,
        participation: { status: { in: [...ACTIVE_PARTICIPATION_STATUSES] } },
      },
      select: { userId: true },
      distinct: ['userId'],
    });
    for (const member of participantUsers) {
      await this.notifications.enqueueNotification(
        member.userId,
        'ANNOUNCEMENT',
        undefined,
        `Suspension temporaire : ${dto.reason.trim()}`,
      );
    }

    return updated;
  }

  async unsuspendHackathon(actorId: string, hackathonId: string, ipAddress?: string) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }

    const updated = await this.prisma.hackathon.update({
      where: { id: hackathonId },
      data: { isSuspended: false, suspensionReason: null, suspendedAt: null },
    });

    await this.audit.record({
      actorId,
      action: 'HACKATHON_UNSUSPENDED',
      targetType: 'Hackathon',
      targetId: hackathonId,
      organizationId: hackathon.organizationId,
      ipAddress,
    });
    return updated;
  }

  // ADM-05 / RG68 / RG72 : Suspension de compte, révocation des sessions et transfert auto de propriété
  async suspendUser(
    actorId: string,
    targetUserId: string,
    dto: SuspensionDto,
    ipAddress?: string,
  ) {
    if (actorId === targetUserId) {
      throw new BadRequestException('Un super-administrateur ne peut pas se suspendre lui-même.');
    }

    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target || target.deletedAt !== null) {
      throw new NotFoundException('Compte introuvable.');
    }
    if (target.globalRole === GlobalRole.SUPER_ADMIN) {
      throw new ForbiddenException('Impossible de suspendre un autre compte super-administrateur ici.');
    }

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const updatedUser = await tx.user.update({
        where: { id: targetUserId },
        data: { status: UserStatus.SUSPENDED },
        select: { id: true, status: true, globalRole: true },
      });

      await tx.session.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: now },
      });

      await this.transferOrCloseOwnedTeams(tx, targetUserId, now);

      await this.audit.record(
        {
          actorId,
          action: 'USER_SUSPENDED',
          targetType: 'User',
          targetId: targetUserId,
          reason: dto.reason.trim(),
          ipAddress,
        },
        tx,
      );

      return updatedUser;
    });
  }

  async unsuspendUser(actorId: string, targetUserId: string, ipAddress?: string) {
    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { status: UserStatus.ACTIVE, failedLoginAttempts: 0, lockedUntil: null },
      select: { id: true, status: true, globalRole: true },
    });
    await this.audit.record({
      actorId,
      action: 'USER_UNSUSPENDED',
      targetType: 'User',
      targetId: targetUserId,
      ipAddress,
    });
    return updated;
  }

  // ADM-06 : Réinitialisation forcée du mot de passe d'un utilisateur par le Super-Admin
  async forceUserPasswordReset(actorId: string, targetUserId: string, ipAddress?: string) {
    if (actorId === targetUserId) {
      throw new BadRequestException('Utilisez votre profil pour modifier votre propre mot de passe.');
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target || target.deletedAt !== null) {
      throw new NotFoundException('Compte introuvable.');
    }
    if (target.globalRole === GlobalRole.SUPER_ADMIN) {
      throw new ForbiddenException('Action refusée sur un compte Super-Admin.');
    }
    if (!this.crypto) {
      throw new BadRequestException('Service cryptographique indisponible.');
    }

    const rawToken = this.crypto.generateSecureToken(32);
    const tokenHash = this.crypto.hashToken(rawToken);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.create({
        data: {
          userId: targetUserId,
          purpose: TokenPurpose.PASSWORD_RESET,
          tokenHash,
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      });
      await tx.session.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: now },
      });
      await this.audit.record(
        {
          actorId,
          action: 'ADMIN_FORCED_PASSWORD_RESET',
          targetType: 'User',
          targetId: targetUserId,
          ipAddress,
        },
        tx,
      );
    });

    const appUrl = this.configService?.get('APP_PUBLIC_URL', { infer: true }) ?? 'http://localhost:3000';
    const resetLink = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
    if (this.mailer) {
      await this.mailer.sendMail({
        to: target.email,
        subject: 'FasoHack — Réinitialisation requise de votre mot de passe',
        text: `Un administrateur a demandé la réinitialisation de votre mot de passe. Utilisez ce lien (1 heure) : ${resetLink}`,
      });
    }

    return { message: 'Lien de réinitialisation envoyé et sessions actives révoquées.' };
  }

  // ADM-06 : Recherche de comptes (sans données privées de projets)
  async listUsers(search?: string) {
    return this.prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(search
          ? {
              profile: {
                OR: [
                  { firstName: { contains: search, mode: 'insensitive' } },
                  { lastName: { contains: search, mode: 'insensitive' } },
                ],
              },
            }
          : {}),
      },
      select: {
        id: true,
        globalRole: true,
        status: true,
        twoFactorEnabled: true,
        preferredLanguage: true,
        createdAt: true,
        profile: {
          select: { firstName: true, lastName: true, profileType: true, city: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  // ADM-07 / RG48 : Consultation en lecture seule du journal d'audit global
  async queryAuditLogs(query: AuditLogsQueryDto) {
    return this.prisma.runWithRlsContext(
      { userId: null, globalRole: GlobalRole.SUPER_ADMIN },
      async (tx) =>
        tx.auditLog.findMany({
          where: {
            ...(query.actorId ? { actorId: query.actorId } : {}),
            ...(query.action ? { action: query.action } : {}),
            ...(query.targetType ? { targetType: query.targetType } : {}),
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
    );
  }

  // ADM-01 / ADM-02 / ADM-03 / NOT-10 : Supervision complète, entonnoir UX et alertes §11.2
  async getPlatformMetrics() {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [
      usersTotal,
      verifiedUsers,
      organizationsTotal,
      hackathonsTotal,
      teamsTotal,
      activeParticipations,
      submittedProjects,
      draftProjects,
      usersByRole,
      hackathonsByStatus,
      notificationsByChannelAndStatus,
      notificationsByEventAndStatus,
      notificationsSent24h,
      notificationsFailed24h,
      languageDistribution,
      openReportsCount,
      lastSchedulerAudit,
      backupSetting,
      dbHealthOk,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { deletedAt: null, status: UserStatus.ACTIVE } }),
      this.prisma.organization.count(),
      this.prisma.hackathon.count({ where: { deletedAt: null } }),
      this.prisma.team.count({ where: { deletedAt: null } }),
      this.prisma.participation.count({ where: { status: { in: [...ACTIVE_PARTICIPATION_STATUSES] } } }),
      this.prisma.submission.count({
        where: { status: { in: [SubmissionStatus.SUBMITTED, SubmissionStatus.LOCKED] } },
      }),
      this.prisma.submission.count({ where: { status: { in: [SubmissionStatus.NOT_SUBMITTED, SubmissionStatus.NOT_SUBMITTED_AFTER_DEADLINE] } } }),
      this.prisma.user.groupBy({ by: ['globalRole', 'status'], _count: { id: true } }),
      this.prisma.hackathon.groupBy({ by: ['status'], where: { deletedAt: null }, _count: { id: true } }),
      this.prisma.notification.groupBy({ by: ['channel', 'status'], _count: { id: true } }),
      this.prisma.notification.groupBy({ by: ['eventType', 'status'], _count: { id: true } }),
      this.prisma.notification.count({
        where: { status: NotificationStatus.SENT, createdAt: { gte: since24h } },
      }),
      this.prisma.notification.count({
        where: { status: NotificationStatus.FAILED, createdAt: { gte: since24h } },
      }),
      this.prisma.user.groupBy({ by: ['preferredLanguage'], _count: { id: true } }),
      this.prisma.contentReport.count({ where: { status: 'OPEN' } }),
      this.prisma.auditLog.findFirst({
        where: {
          action: {
            in: [
              'HACKATHON_PHASE_AUTO_TRANSITION',
              'HACKATHON_SUBMISSIONS_LOCKED_AT_DEADLINE',
              'HACKATHON_REMINDER_DISPATCHED',
            ],
          },
        },
        orderBy: { createdAt: 'desc' },
        select: { action: true, createdAt: true },
      }),
      this.prisma.platformSetting.findUnique({ where: { key: 'backup_status' } }),
      this.prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
    ]);

    const apiTelemetry = this.telemetry?.getApiSnapshot() ?? {
      totalRequests: 0,
      total4xx: 0,
      total5xx: 0,
      sampleCount: 0,
      p50Ms: 0,
      p95Ms: 0,
      errorRate4xxPct: 0,
      errorRate5xxPct: 0,
    };
    const uxClientTelemetry = this.telemetry?.getUxSnapshot() ?? {
      samplesCount: 0,
      mobileSharePct: 0,
      desktopSharePct: 0,
      avgPageLoadMs: 0,
      slowPages: [],
    };

    let bullmq = { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0, connected: false };
    if (this.notificationsQueue) {
      try {
        const counts = await this.notificationsQueue.getJobCounts(
          'waiting',
          'active',
          'completed',
          'failed',
          'delayed',
        );
        bullmq = {
          waiting: counts.waiting ?? 0,
          active: counts.active ?? 0,
          completed: counts.completed ?? 0,
          failed: counts.failed ?? 0,
          delayed: counts.delayed ?? 0,
          connected: true,
        };
      } catch {
        bullmq = { ...bullmq, connected: false };
      }
    }

    const totalNotifs24h = notificationsSent24h + notificationsFailed24h;
    const notifFailureRatePct =
      totalNotifs24h > 0 ? Math.round((notificationsFailed24h / totalNotifs24h) * 1000) / 10 : 0;
    const smsVolumeTotal = notificationsByChannelAndStatus
      .filter((row) => row.channel === NotificationChannelType.SMS)
      .reduce((sum, row) => sum + row._count.id, 0);

    const alerts: Array<{ code: string; severity: 'WARNING' | 'CRITICAL'; message: string }> = [];
    if (apiTelemetry.sampleCount >= 20 && apiTelemetry.errorRate5xxPct > 5) {
      alerts.push({
        code: 'API_5XX_THRESHOLD',
        severity: 'CRITICAL',
        message: `Taux d'erreur HTTP 5xx élevé (${apiTelemetry.errorRate5xxPct}%)`,
      });
    }
    if (totalNotifs24h >= 10 && notifFailureRatePct > 5) {
      alerts.push({
        code: 'NOTIF_FAILURE_THRESHOLD',
        severity: 'WARNING',
        message: `Taux d'échec des notifications sur 24h élevé (${notifFailureRatePct}%)`,
      });
    }
    if (bullmq.waiting + bullmq.failed > 50) {
      alerts.push({
        code: 'QUEUE_BACKLOG_HIGH',
        severity: 'WARNING',
        message: `File BullMQ chargée (${bullmq.waiting} en attente, ${bullmq.failed} en échec)`,
      });
    }
    if (!dbHealthOk) {
      alerts.push({
        code: 'DB_UNHEALTHY',
        severity: 'CRITICAL',
        message: 'Base de données PostgreSQL injoignable.',
      });
    }

    const totalProjects = submittedProjects + draftProjects;
    const verificationRatePct =
      usersTotal > 0 ? Math.round((verifiedUsers / usersTotal) * 1000) / 10 : 0;
    const submissionAbandonmentPct =
      totalProjects > 0 ? Math.round((draftProjects / totalProjects) * 1000) / 10 : 0;

    return {
      generatedAt: new Date().toISOString(),
      usersTotal,
      organizationsTotal,
      hackathonsTotal,
      activeParticipations,
      openReports: openReportsCount,
      notificationsSent24h,
      notificationsFailed24h,
      users: usersByRole,
      hackathons: hackathonsByStatus,
      notifications: notificationsByChannelAndStatus,
      notificationsByEvent: notificationsByEventAndStatus,
      notificationFailureRatePct: notifFailureRatePct,
      smsVolumeTotal,
      uxLanguageBreakdown: languageDistribution,
      uxFunnel: {
        verifiedUsers,
        teamsTotal,
        submittedProjects,
        draftProjects,
        verificationRatePct,
        submissionAbandonmentPct,
        clientTelemetry: uxClientTelemetry,
      },
      apiTelemetry,
      bullmq,
      health: {
        database: dbHealthOk ? 'UP' : 'DOWN',
        redisQueue: bullmq.connected ? 'UP' : 'STANDBY',
        encryptionKeyVersion: this.configService?.get('ENCRYPTION_KEY_VERSION', { infer: true }) ?? 1,
        clamavEnabled: this.configService?.get('CLAMAV_ENABLED', { infer: true }) ?? false,
      },
      operations: {
        lastSchedulerEvent: lastSchedulerAudit,
        lastBackup: backupSetting?.value ?? null,
      },
      alerts,
    };
  }

  // ADM-02 : Suivi sauvegardes et rotation des clés AES-256-GCM
  async recordBackupStatus(actorId: string, dto: RecordBackupStatusDto, ipAddress?: string) {
    const value: Prisma.InputJsonValue = {
      artifactName: dto.artifactName.trim(),
      checksumSha256: dto.checksumSha256.trim(),
      verifiedRestore: dto.verifiedRestore,
      recordedAt: new Date().toISOString(),
    };
    const setting = await this.prisma.platformSetting.upsert({
      where: { key: 'backup_status' },
      update: { value, updatedById: actorId },
      create: { key: 'backup_status', value, updatedById: actorId },
    });
    await this.audit.record({
      actorId,
      action: 'PLATFORM_BACKUP_RECORDED',
      targetType: 'PlatformSetting',
      targetId: setting.id,
      metadata: { artifactName: dto.artifactName.trim(), verifiedRestore: dto.verifiedRestore },
      ipAddress,
    });
    return setting.value;
  }

  async rotateEncryptionKeys(actorId: string, ipAddress?: string) {
    if (!this.crypto || !this.configService) {
      throw new BadRequestException('Service cryptographique indisponible.');
    }
    const targetVersion = this.configService.get('ENCRYPTION_KEY_VERSION', { infer: true });

    const [outdatedChannels, outdatedUsers] = await Promise.all([
      this.prisma.userChannel.findMany({ where: { keyVersion: { not: targetVersion } } }),
      this.prisma.user.findMany({
        where: {
          twoFactorSecretEncrypted: { not: null },
          twoFactorKeyVersion: { not: targetVersion },
        },
        select: { id: true, twoFactorSecretEncrypted: true, twoFactorKeyVersion: true },
      }),
    ]);

    let rotatedChannels = 0;
    let rotatedTwoFactorSecrets = 0;

    await this.prisma.$transaction(async (tx) => {
      for (const ch of outdatedChannels) {
        const plain = this.crypto!.decrypt(ch.identifierEncrypted, ch.keyVersion);
        const reEncrypted = this.crypto!.encrypt(plain);
        await tx.userChannel.update({
          where: { id: ch.id },
          data: { identifierEncrypted: reEncrypted.ciphertext, keyVersion: reEncrypted.keyVersion },
        });
        rotatedChannels += 1;
      }

      for (const usr of outdatedUsers) {
        if (!usr.twoFactorSecretEncrypted) continue;
        const plain = this.crypto!.decrypt(usr.twoFactorSecretEncrypted, usr.twoFactorKeyVersion);
        const reEncrypted = this.crypto!.encrypt(plain);
        await tx.user.update({
          where: { id: usr.id },
          data: {
            twoFactorSecretEncrypted: reEncrypted.ciphertext,
            twoFactorKeyVersion: reEncrypted.keyVersion,
          },
        });
        rotatedTwoFactorSecrets += 1;
      }

      await this.audit.record(
        {
          actorId,
          action: 'ENCRYPTION_KEYS_ROTATED',
          targetType: 'PlatformSecurity',
          metadata: { targetVersion, rotatedChannels, rotatedTwoFactorSecrets },
          ipAddress,
        },
        tx,
      );
    });

    return { targetVersion, rotatedChannels, rotatedTwoFactorSecrets };
  }

  // ADM-03 : Collecte de télémétrie UX non-PII
  recordUxTelemetry(dto: RecordUxTelemetryDto) {
    this.telemetry?.recordUx(dto.path, dto.loadMs, dto.deviceType);
    return { recorded: true };
  }

  // ADM-02 / ADM-09 : Mode maintenance & bornes de la plateforme
  async getPublicPlatformStatus() {
    const [maintenanceSetting, boundsSetting] = await Promise.all([
      this.prisma.platformSetting.findUnique({ where: { key: 'maintenance_mode' } }),
      this.prisma.platformSetting.findUnique({ where: { key: 'platform_bounds' } }),
    ]);
    const maint = (maintenanceSetting?.value ?? {}) as Record<string, unknown>;
    const bounds = (boundsSetting?.value ?? {}) as Record<string, unknown>;
    return {
      maintenanceMode: Boolean(maint.enabled),
      maintenanceMessageFr:
        typeof maint.messageFr === 'string' ? maint.messageFr : null,
      maintenanceMessageEn:
        typeof maint.messageEn === 'string' ? maint.messageEn : null,
      activeLanguages: Array.isArray(bounds.activeLanguages)
        ? bounds.activeLanguages
        : ['FR', 'EN'],
    };
  }

  async setMaintenanceMode(actorId: string, dto: MaintenanceModeDto, ipAddress?: string) {
    const value: Prisma.InputJsonValue = {
      enabled: dto.enabled,
      messageFr: dto.messageFr ?? 'Maintenance en cours.',
      messageEn: dto.messageEn ?? 'Maintenance in progress.',
      updatedAt: new Date().toISOString(),
    };
    await this.prisma.platformSetting.upsert({
      where: { key: 'maintenance_mode' },
      update: { value, updatedById: actorId },
      create: { key: 'maintenance_mode', value, updatedById: actorId },
    });
    await this.audit.record({
      actorId,
      action: 'PLATFORM_MAINTENANCE_UPDATED',
      targetType: 'PlatformSetting',
      metadata: { enabled: dto.enabled },
      ipAddress,
    });
    return this.getPublicPlatformStatus();
  }

  async updatePlatformBounds(actorId: string, dto: PlatformBoundsDto, ipAddress?: string) {
    const value: Prisma.InputJsonValue = {
      maxFilesPerSubmission: dto.maxFilesPerSubmission,
      maxFileSizeMb: dto.maxFileSizeMb,
      allowedFileFormats: dto.allowedFileFormats,
      activeLanguages: dto.activeLanguages,
    };
    const setting = await this.prisma.platformSetting.upsert({
      where: { key: 'platform_bounds' },
      update: { value, updatedById: actorId },
      create: { key: 'platform_bounds', value, updatedById: actorId },
    });
    await this.audit.record({
      actorId,
      action: 'PLATFORM_BOUNDS_UPDATED',
      targetType: 'PlatformSetting',
      targetId: setting.id,
      ipAddress,
    });
    return setting;
  }

  // ADM-04 : Workflow dédié des retours utilisateurs
  async submitFeedback(actorId: string, dto: SubmitFeedbackDto, ipAddress?: string) {
    const id = randomUUID();
    const now = new Date().toISOString();
    const entry: FeedbackEntry = {
      id,
      userId: actorId,
      category: dto.category.trim(),
      message: dto.message.trim(),
      status: 'NEW',
      adminNote: null,
      createdAt: now,
      updatedAt: now,
    };

    await this.prisma.platformSetting.create({
      data: {
        key: `${FEEDBACK_KEY_PREFIX}${id}`,
        value: entry as unknown as Prisma.InputJsonValue,
        updatedById: actorId,
      },
    });

    await this.audit.record({
      actorId,
      action: 'USER_FEEDBACK_SUBMITTED',
      targetType: 'PlatformFeedback',
      targetId: id,
      metadata: { category: entry.category },
      ipAddress,
    });
    return { message: 'Retour enregistré avec succès.' };
  }

  async listFeedbacks(): Promise<FeedbackEntry[]> {
    const rows = await this.prisma.platformSetting.findMany({
      where: { key: { startsWith: FEEDBACK_KEY_PREFIX } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    return rows.map((row) => row.value as unknown as FeedbackEntry);
  }

  async handleFeedback(
    actorId: string,
    feedbackId: string,
    dto: HandleFeedbackDto,
    ipAddress?: string,
  ): Promise<FeedbackEntry> {
    const key = `${FEEDBACK_KEY_PREFIX}${feedbackId}`;
    const existing = await this.prisma.platformSetting.findUnique({ where: { key } });
    if (!existing) {
      throw new NotFoundException('Retour utilisateur introuvable.');
    }

    const current = existing.value as unknown as FeedbackEntry;
    const updated: FeedbackEntry = {
      ...current,
      status: dto.status,
      adminNote: dto.adminNote !== undefined ? dto.adminNote.trim() : current.adminNote,
      updatedAt: new Date().toISOString(),
    };

    await this.prisma.platformSetting.update({
      where: { key },
      data: {
        value: updated as unknown as Prisma.InputJsonValue,
        updatedById: actorId,
      },
    });

    await this.audit.record({
      actorId,
      action: 'USER_FEEDBACK_HANDLED',
      targetType: 'PlatformFeedback',
      targetId: feedbackId,
      metadata: { status: dto.status },
      ipAddress,
    });

    return updated;
  }

  // PRJ-11 / ADM-08 : Signalement & modération des contenus publics (sans ouvrir le privé RG53)
  async createContentReport(actorId: string, dto: CreateContentReportDto) {
    return this.prisma.contentReport.create({
      data: {
        reporterId: actorId,
        targetType: dto.targetType.trim().toUpperCase(),
        targetId: dto.targetId,
        reason: dto.reason.trim(),
      },
    });
  }

  async listContentReports() {
    return this.prisma.contentReport.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async handleContentReport(
    actorId: string,
    reportId: string,
    dto: HandleContentReportDto,
    ipAddress?: string,
  ) {
    const report = await this.prisma.contentReport.findUnique({ where: { id: reportId } });
    if (!report) {
      throw new NotFoundException('Signalement introuvable.');
    }

    if (dto.hidePublicTarget) {
      if (report.targetType === 'ANNOUNCEMENT') {
        await this.prisma.hackathonAnnouncement.updateMany({
          where: { id: report.targetId },
          data: { isHidden: true },
        });
      } else if (report.targetType === 'PROJECT') {
        await this.prisma.$executeRaw`
          UPDATE projects
          SET is_hidden = true
          WHERE id = ${report.targetId}::uuid AND visibility = 'PUBLIC'
        `;
      }
    }

    const updated = await this.prisma.contentReport.update({
      where: { id: reportId },
      data: {
        status: dto.status,
        handledById: actorId,
        handledAt: new Date(),
      },
    });

    await this.audit.record({
      actorId,
      action: 'CONTENT_REPORT_HANDLED',
      targetType: 'ContentReport',
      targetId: reportId,
      metadata: { status: dto.status, hidePublicTarget: Boolean(dto.hidePublicTarget) },
      ipAddress,
    });

    return updated;
  }

  // RG72 : Transfert automatique de propriété vers le plus ancien admin, sinon membre, sinon clôture
  private async transferOrCloseOwnedTeams(
    tx: Prisma.TransactionClient,
    suspendedUserId: string,
    now: Date,
  ): Promise<void> {
    const [ownerRole, ownedMemberships] = await Promise.all([
      tx.contextualRole.findUnique({ where: { code: 'TEAM_OWNER' } }),
      tx.teamMember.findMany({
        where: { userId: suspendedUserId, isOwner: true, status: TeamMemberStatus.ACTIVE },
      }),
    ]);

    for (const ownership of ownedMemberships) {
      const otherOwners = await tx.teamMember.count({
        where: {
          teamId: ownership.teamId,
          userId: { not: suspendedUserId },
          isOwner: true,
          status: TeamMemberStatus.ACTIVE,
        },
      });
      if (otherOwners > 0) {
        await tx.teamMember.update({
          where: { id: ownership.id },
          data: { status: TeamMemberStatus.REMOVED, isOwner: false, leftAt: now },
        });
        continue;
      }

      const candidates = await tx.teamMember.findMany({
        where: {
          teamId: ownership.teamId,
          userId: { not: suspendedUserId },
          status: TeamMemberStatus.ACTIVE,
          user: { status: UserStatus.ACTIVE, deletedAt: null },
        },
        include: { contextualRole: true },
        orderBy: { joinedAt: 'asc' },
      });

      const successor =
        candidates.find((c) => c.contextualRole.code === 'TEAM_ADMIN') ?? candidates[0] ?? null;

      await tx.teamMember.update({
        where: { id: ownership.id },
        data: { status: TeamMemberStatus.REMOVED, isOwner: false, leftAt: now },
      });

      if (successor && ownerRole) {
        await tx.teamMember.update({
          where: { id: successor.id },
          data: { isOwner: true, contextualRoleId: ownerRole.id },
        });
      } else {
        const activeParticipations = await tx.participation.count({
          where: {
            teamId: ownership.teamId,
            status: { in: [...ACTIVE_PARTICIPATION_STATUSES] },
          },
        });
        await tx.team.update({
          where: { id: ownership.teamId },
          data: activeParticipations > 0 ? { isSuspended: true } : { deletedAt: now },
        });
      }
    }
  }
}
