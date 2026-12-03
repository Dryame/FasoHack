import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GlobalRole,
  HackathonStatus,
  OrganizationStatus,
  ParticipationStatus,
  Prisma,
  TeamMemberStatus,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AuditLogsQueryDto,
  CreateContentReportDto,
  HandleContentReportDto,
  MaintenanceModeDto,
  PlatformBoundsDto,
  SubmitFeedbackDto,
  SuspensionDto,
} from './dto/admin.dto';

const ACTIVE_PARTICIPATION_STATUSES: readonly ParticipationStatus[] = [
  ParticipationStatus.REGISTERED,
  ParticipationStatus.WAITLISTED,
  ParticipationStatus.ACCEPTED,
];

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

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

  // ADM-01 / ADM-03 / NOT-10 : Métriques globales et taux d'échec des notifications
  async getPlatformMetrics() {
    const [
      usersByRole,
      hackathonsByStatus,
      notificationsByChannelAndStatus,
      languageDistribution,
      openReportsCount,
    ] = await Promise.all([
      this.prisma.user.groupBy({ by: ['globalRole', 'status'], _count: { id: true } }),
      this.prisma.hackathon.groupBy({ by: ['status'], where: { deletedAt: null }, _count: { id: true } }),
      this.prisma.notification.groupBy({
        by: ['channel', 'status'],
        _count: { id: true },
      }),
      this.prisma.user.groupBy({ by: ['preferredLanguage'], _count: { id: true } }),
      this.prisma.contentReport.count({ where: { status: 'OPEN' } }),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      users: usersByRole,
      hackathons: hackathonsByStatus,
      notifications: notificationsByChannelAndStatus,
      uxLanguageBreakdown: languageDistribution,
      openModerationReports: openReportsCount,
    };
  }

  // ADM-02 / ADM-09 : Mode maintenance & bornes de la plateforme
  async getPublicPlatformStatus() {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: 'maintenance_mode' },
    });
    return setting?.value ?? { enabled: false };
  }

  async setMaintenanceMode(actorId: string, dto: MaintenanceModeDto, ipAddress?: string) {
    const value: Prisma.InputJsonValue = {
      enabled: dto.enabled,
      messageFr: dto.messageFr ?? 'Maintenance en cours.',
      messageEn: dto.messageEn ?? 'Maintenance in progress.',
      updatedAt: new Date().toISOString(),
    };
    const setting = await this.prisma.platformSetting.upsert({
      where: { key: 'maintenance_mode' },
      update: { value, updatedById: actorId },
      create: { key: 'maintenance_mode', value, updatedById: actorId },
    });
    await this.audit.record({
      actorId,
      action: 'PLATFORM_MAINTENANCE_UPDATED',
      targetType: 'PlatformSetting',
      targetId: setting.id,
      metadata: { enabled: dto.enabled },
      ipAddress,
    });
    return setting;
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

  // ADM-04 : Retours utilisateurs
  async submitFeedback(actorId: string, dto: SubmitFeedbackDto, ipAddress?: string) {
    await this.audit.record({
      actorId,
      action: 'USER_FEEDBACK_SUBMITTED',
      targetType: 'PlatformFeedback',
      metadata: { category: dto.category.trim(), message: dto.message.trim() },
      ipAddress,
    });
    return { message: 'Retour enregistré avec succès.' };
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
