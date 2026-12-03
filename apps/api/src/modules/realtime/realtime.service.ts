import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnnouncementTarget,
  GlobalRole,
  HackathonStatus,
  OrganizationStatus,
  ParticipationStatus,
  SubmissionStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { CreateAnnouncementDto } from './dto/announcement.dto';
import { RealtimeGateway } from './realtime.gateway';

@Injectable()
export class RealtimeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
    private readonly gateway: RealtimeGateway,
  ) {}

  // SUI-01 à SUI-04, SUI-06, SUI-08 : Vue de suivi en direct pour l'organisateur (zéro classement D22/RG63)
  async getOrganizerLiveSummary(actorId: string, actorRole: GlobalRole, hackathonId: string) {
    const hackathon = await this.assertHackathonMonitorAccess(actorId, hackathonId);

    const [
      participationsByStatus,
      submissionsByStatus,
      checkinCount,
      openSupportCount,
      recentActivity,
    ] = await Promise.all([
      this.prisma.participation.groupBy({
        by: ['status'],
        where: { hackathonId },
        _count: { id: true },
      }),
      this.prisma.participation.groupBy({
        by: ['submissionStatus'],
        where: {
          hackathonId,
          status: { in: [ParticipationStatus.REGISTERED, ParticipationStatus.ACCEPTED] },
        },
        _count: { id: true },
      }),
      this.prisma.checkin.count({ where: { hackathonId } }),
      this.prisma.supportRequest.count({
        where: { hackathonId, status: { in: ['OPEN', 'IN_PROGRESS'] } },
      }),
      this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, (tx) => tx.auditLog.findMany({
        where: { organizationId: hackathon.organizationId },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          actorId: true,
          createdAt: true,
        },
      })),
    ]);

    const statusCounts: Record<ParticipationStatus, number> = {
      REGISTERED: 0,
      WAITLISTED: 0,
      ACCEPTED: 0,
      REJECTED: 0,
      WITHDRAWN: 0,
      CANCELLED: 0,
    };
    for (const row of participationsByStatus) {
      statusCounts[row.status] = row._count.id;
    }

    const occupiedSpots = statusCounts.REGISTERED + statusCounts.ACCEPTED;
    const remainingSpots =
      hackathon.maxTeams === null ? null : Math.max(0, hackathon.maxTeams - occupiedSpots);

    const submissionCounts: Record<SubmissionStatus, number> = {
      NOT_SUBMITTED: 0,
      SUBMITTED: 0,
      NOT_SUBMITTED_AFTER_DEADLINE: 0,
      LOCKED: 0,
    };
    for (const row of submissionsByStatus) {
      submissionCounts[row.submissionStatus] = row._count.id;
    }

    return {
      hackathonId: hackathon.id,
      status: hackathon.status,
      serverTimeUtc: new Date().toISOString(),
      nextMilestone: this.computeNextMilestone(hackathon),
      counters: {
        occupiedSpots,
        remainingSpots,
        waitlisted: statusCounts.WAITLISTED,
        byParticipationStatus: statusCounts,
        bySubmissionStatus: submissionCounts,
        checkedInParticipants: checkinCount,
        activeSupportRequests: openSupportCount,
      },
      activityFeed: recentActivity,
    };
  }

  // SUI-09 : Suivi côté participant (RG63 : jamais de classement avant publication)
  async getParticipantLiveStatus(actorId: string, hackathonId: string) {
    const membership = await this.prisma.participationMember.findFirst({
      where: { hackathonId, userId: actorId, leftAt: null },
      include: {
        participation: {
          include: {
            team: { select: { id: true, name: true } },
            hackathon: {
              select: {
                id: true,
                status: true,
                isSuspended: true,
                registrationOpensAt: true,
                registrationClosesAt: true,
                startsAt: true,
                submissionDeadline: true,
                endsAt: true,
                evaluationStartsAt: true,
                evaluationEndsAt: true,
                resultsPublished: true,
              },
            },
          },
        },
      },
    });
    if (!membership) {
      throw new ForbiddenException('Vous ne participez pas à ce hackathon.');
    }

    const announcements = await this.listAnnouncementsForUser(
      hackathonId,
      membership.participation.status,
    );

    return {
      participationId: membership.participationId,
      team: membership.participation.team,
      participationStatus: membership.participation.status,
      submissionStatus: membership.participation.submissionStatus,
      hackathonStatus: membership.participation.hackathon.status,
      resultsPublished: membership.participation.hackathon.resultsPublished,
      serverTimeUtc: new Date().toISOString(),
      nextMilestone: this.computeNextMilestone(membership.participation.hackathon),
      announcements,
    };
  }

  // SUI-05 / NOT-09 : Publication d'une annonce bilingue ciblée (ALL | ACCEPTED | WAITLISTED)
  async publishAnnouncement(
    actorId: string,
    hackathonId: string,
    dto: CreateAnnouncementDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
      include: { organization: { select: { status: true } } },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (hackathon.isSuspended || hackathon.organization.status === OrganizationStatus.SUSPENDED) {
      throw new ForbiddenException('RG67: Ce hackathon est suspendu.');
    }

    const [hackPerms, orgPerms] = await Promise.all([
      this.authz.getHackathonPermissions(actorId, hackathonId),
      this.authz.getOrganizationPermissions(actorId, hackathon.organizationId),
    ]);
    if (!hackPerms.has('hackathon.publish') && !orgPerms.has('organisation.members.manage')) {
      throw new ForbiddenException('Permission hackathon.publish requise pour publier une annonce.');
    }

    const announcement = await this.prisma.hackathonAnnouncement.create({
      data: {
        hackathonId,
        authorId: actorId,
        target: dto.target,
        isPinned: dto.isPinned ?? false,
        translations: {
          create: dto.translations.map((t) => ({
            language: t.language,
            title: t.title.trim(),
            content: t.content.trim(),
          })),
        },
      },
      include: { translations: true },
    });

    await this.audit.record({
      actorId,
      action: 'HACKATHON_ANNOUNCEMENT_PUBLISHED',
      targetType: 'HackathonAnnouncement',
      targetId: announcement.id,
      organizationId: hackathon.organizationId,
      metadata: { hackathonId, target: dto.target },
      ipAddress,
    });

    if (dto.target === AnnouncementTarget.ALL) {
      this.gateway.emitToRoom(`hackathon:${hackathonId}:participants`, 'announcement:new', announcement);
    } else {
      const targetStatus =
        dto.target === AnnouncementTarget.ACCEPTED
          ? ParticipationStatus.ACCEPTED
          : ParticipationStatus.WAITLISTED;
      this.gateway.emitToRoom(
        `hackathon:${hackathonId}:status:${targetStatus}`,
        'announcement:new',
        announcement,
      );
    }

    return announcement;
  }

  async listAnnouncementsForUser(
    hackathonId: string,
    participationStatus?: ParticipationStatus,
  ) {
    const allowedTargets: AnnouncementTarget[] = [AnnouncementTarget.ALL];
    if (participationStatus === ParticipationStatus.ACCEPTED) {
      allowedTargets.push(AnnouncementTarget.ACCEPTED);
    } else if (participationStatus === ParticipationStatus.WAITLISTED) {
      allowedTargets.push(AnnouncementTarget.WAITLISTED);
    }

    return this.prisma.hackathonAnnouncement.findMany({
      where: {
        hackathonId,
        isHidden: false,
        target: { in: allowedTargets },
      },
      include: { translations: true },
      orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
    });
  }

  broadcastHackathonCounters(hackathonId: string, payload: unknown): void {
    this.gateway.emitToRoom(`hackathon:${hackathonId}:organizers`, 'hackathon:counters', payload);
  }

  broadcastParticipationEvent(
    hackathonId: string,
    participationId: string,
    event: string,
    payload: unknown,
  ): void {
    this.gateway.emitToRoom(`participation:${participationId}`, event, payload);
    this.gateway.emitToRoom(`hackathon:${hackathonId}:organizers`, event, payload);
  }

  broadcastSupportEvent(hackathonId: string, participationId: string, event: string, payload: unknown): void {
    this.gateway.emitToRoom(`hackathon:${hackathonId}:staff`, event, payload);
    this.gateway.emitToRoom(`participation:${participationId}`, event, payload);
  }

  private computeNextMilestone(hackathon: {
    status: HackathonStatus;
    registrationOpensAt: Date | null;
    registrationClosesAt: Date | null;
    startsAt: Date | null;
    submissionDeadline: Date | null;
    endsAt: Date | null;
    evaluationStartsAt: Date | null;
    evaluationEndsAt: Date | null;
  }): { code: string; at: string | null } {
    switch (hackathon.status) {
      case HackathonStatus.PUBLISHED:
        return { code: 'REGISTRATION_OPEN', at: hackathon.registrationOpensAt?.toISOString() ?? null };
      case HackathonStatus.REGISTRATION_OPEN:
        return { code: 'IN_PROGRESS', at: hackathon.startsAt?.toISOString() ?? null };
      case HackathonStatus.IN_PROGRESS:
        return { code: 'SUBMISSION_DEADLINE', at: hackathon.submissionDeadline?.toISOString() ?? null };
      case HackathonStatus.EVALUATION:
        return { code: 'EVALUATION_END', at: hackathon.evaluationEndsAt?.toISOString() ?? null };
      default:
        return { code: hackathon.status, at: null };
    }
  }

  private async assertHackathonMonitorAccess(actorId: string, hackathonId: string) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }

    const [hackPerms, orgPerms] = await Promise.all([
      this.authz.getHackathonPermissions(actorId, hackathonId),
      this.authz.getOrganizationPermissions(actorId, hackathon.organizationId),
    ]);
    if (!hackPerms.has('hackathon.monitor') && !orgPerms.has('organisation.members.manage')) {
      throw new ForbiddenException('Permission hackathon.monitor requise.');
    }
    return hackathon;
  }
}
