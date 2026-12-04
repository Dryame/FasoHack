import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { HackathonStatus, OrganizationStatus, ParticipationStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { CreateAnnouncementDto } from './dto/hackathon.dto';
import { HackathonsService } from './hackathons.service';

const ALLOWED_TRANSITIONS: Readonly<Record<HackathonStatus, readonly HackathonStatus[]>> = {
  [HackathonStatus.DRAFT]: [HackathonStatus.PUBLISHED],
  [HackathonStatus.PUBLISHED]: [HackathonStatus.REGISTRATION_OPEN],
  [HackathonStatus.REGISTRATION_OPEN]: [HackathonStatus.IN_PROGRESS],
  [HackathonStatus.IN_PROGRESS]: [HackathonStatus.EVALUATION],
  [HackathonStatus.EVALUATION]: [HackathonStatus.CLOSED],
  [HackathonStatus.CLOSED]: [HackathonStatus.RESULTS_PUBLISHED],
  [HackathonStatus.RESULTS_PUBLISHED]: [HackathonStatus.ARCHIVED],
  [HackathonStatus.ARCHIVED]: [],
  [HackathonStatus.CANCELLED]: [],
};

@Injectable()
export class HackathonLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hackathonsService: HackathonsService,
    private readonly authorizationService: AuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async publish(userId: string, hackathonId: string, ipAddress?: string) {
    const hackathon = await this.prisma.hackathon.findUnique({
      where: { id: hackathonId },
      include: { translations: true, organization: { select: { status: true } } },
    });
    if (!hackathon || hackathon.deletedAt !== null) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (hackathon.status !== HackathonStatus.DRAFT) {
      throw new BadRequestException('Seul un brouillon peut être publié.');
    }
    if (hackathon.organization.status === OrganizationStatus.SUSPENDED) {
      throw new ForbiddenException('RG09: Impossible de publier sur une organisation suspendue.');
    }

    const perms = await this.authorizationService.getHackathonPermissions(userId, hackathonId);
    if (!perms.has('hackathon.publish')) {
      throw new ForbiddenException('Permission hackathon.publish requise.');
    }

    // Contrôles §4.6 : traduction+règlement, 7 dates, au moins 1 profil admis
    if (!hackathon.translations.some((t) => Boolean(t.rules?.trim()))) {
      throw new BadRequestException('RG85: Règlement obligatoire dans au moins une langue.');
    }
    if (hackathon.allowedProfiles.length === 0) {
      throw new BadRequestException('RG15: Au moins un profil admis est requis.');
    }
    if (!hackathon.registrationOpensAt || !hackathon.evaluationEndsAt) {
      throw new BadRequestException('RG86: Le calendrier complet des 7 dates est obligatoire.');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.hackathon.update({
        where: { id: hackathonId },
        data: { status: HackathonStatus.PUBLISHED },
      });
      HackathonsService.invalidatePublicDirectoryCache();
    await this.auditService.record(
        {
          actorId: userId,
          action: 'HACKATHON_PUBLISHED',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          ipAddress,
        },
        tx,
      );
      return updated;
    });
  }

  async transitionPhase(userId: string, hackathonId: string, targetStatus: HackathonStatus, ipAddress?: string) {
    const hackathon = await this.hackathonsService.assertEditable(userId, hackathonId, 'hackathon.update');
    const nextAllowed = ALLOWED_TRANSITIONS[hackathon.status];
    if (!nextAllowed.includes(targetStatus)) {
      throw new BadRequestException(`Transition interdite : ${hackathon.status} -> ${targetStatus}`);
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.hackathon.update({
        where: { id: hackathonId },
        data: { status: targetStatus },
      });
      HackathonsService.invalidatePublicDirectoryCache();
    await this.auditService.record(
        {
          actorId: userId,
          action: 'HACKATHON_PHASE_CHANGED',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          metadata: { from: hackathon.status, to: targetStatus },
          ipAddress,
        },
        tx,
      );
      return updated;
    });
  }

  // RG71 : Annulation irréversible avant clôture, participations annulées, soumissions conservées
  async cancel(userId: string, hackathonId: string, reason: string, ipAddress?: string) {
    const hackathon = await this.hackathonsService.assertEditable(userId, hackathonId, 'hackathon.cancel');
    const cancellable: readonly HackathonStatus[] = [
      HackathonStatus.PUBLISHED,
      HackathonStatus.REGISTRATION_OPEN,
      HackathonStatus.IN_PROGRESS,
      HackathonStatus.EVALUATION,
    ];
    if (!cancellable.includes(hackathon.status)) {
      throw new BadRequestException("RG71: L'annulation n'est possible qu'entre la publication et l'évaluation.");
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.hackathon.update({
        where: { id: hackathonId },
        data: { status: HackathonStatus.CANCELLED, cancellationReason: reason, cancelledAt: new Date() },
      });

      await tx.participation.updateMany({
        where: {
          hackathonId,
          status: { in: [ParticipationStatus.REGISTERED, ParticipationStatus.WAITLISTED, ParticipationStatus.ACCEPTED] },
        },
        data: { status: ParticipationStatus.CANCELLED, decisionReason: reason },
      });

      HackathonsService.invalidatePublicDirectoryCache();
    await this.auditService.record(
        {
          actorId: userId,
          action: 'HACKATHON_CANCELLED',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          reason,
          ipAddress,
        },
        tx,
      );
      return updated;
    });
  }

  // RG87 : Archivage manuel après publication des résultats
  async archive(userId: string, hackathonId: string, ipAddress?: string) {
    const hackathon = await this.hackathonsService.assertEditable(userId, hackathonId, 'hackathon.archive');
    if (hackathon.status !== HackathonStatus.RESULTS_PUBLISHED) {
      throw new BadRequestException("RG87: Seul un hackathon aux résultats publiés peut être archivé.");
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.hackathon.update({
        where: { id: hackathonId },
        data: { status: HackathonStatus.ARCHIVED },
      });
      HackathonsService.invalidatePublicDirectoryCache();
    await this.auditService.record(
        {
          actorId: userId,
          action: 'HACKATHON_ARCHIVED',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          ipAddress,
        },
        tx,
      );
      return updated;
    });
  }

  // RG13 & RG87 : Suppression logique uniquement à l'état brouillon
  async deleteDraft(userId: string, hackathonId: string, ipAddress?: string) {
    const hackathon = await this.hackathonsService.assertEditable(userId, hackathonId, 'hackathon.delete_draft');
    if (hackathon.status !== HackathonStatus.DRAFT) {
      throw new BadRequestException('RG13: Seul un hackathon au statut brouillon peut être supprimé.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.hackathon.update({ where: { id: hackathonId }, data: { deletedAt: new Date() } });
      HackathonsService.invalidatePublicDirectoryCache();
    await this.auditService.record(
        {
          actorId: userId,
          action: 'HACKATHON_DRAFT_DELETED',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          ipAddress,
        },
        tx,
      );
    });
    return { message: 'Brouillon supprimé.' };
  }

  async publishAnnouncement(userId: string, hackathonId: string, dto: CreateAnnouncementDto) {
    await this.hackathonsService.assertEditable(userId, hackathonId, 'hackathon.publish');

    return this.prisma.hackathonAnnouncement.create({
      data: {
        hackathonId,
        authorId: userId,
        target: dto.target,
        isPinned: dto.isPinned,
        translations: { createMany: { data: dto.translations } },
      },
      include: { translations: true },
    });
  }

  async listOrganizerAnnouncements(userId: string, hackathonId: string) {
    const perms = await this.authorizationService.getHackathonPermissions(userId, hackathonId);
    if (!perms.has('hackathon.publish') && !perms.has('hackathon.monitor')) {
      throw new ForbiddenException('Permissions insuffisantes pour consulter les annonces organisateur.');
    }
    return this.prisma.hackathonAnnouncement.findMany({
      where: { hackathonId },
      include: { translations: true },
      orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
    });
  }

  async setAnnouncementModeration(
    userId: string,
    hackathonId: string,
    announcementId: string,
    isHidden: boolean,
    reason?: string,
    ipAddress?: string,
  ) {
    const perms = await this.authorizationService.getHackathonPermissions(userId, hackathonId);
    if (!perms.has('hackathon.publish') && !perms.has('hackathon.monitor')) {
      throw new ForbiddenException('Permissions insuffisantes pour modérer cette annonce.');
    }
    const existing = await this.prisma.hackathonAnnouncement.findFirst({
      where: { id: announcementId, hackathonId },
    });
    if (!existing) {
      throw new NotFoundException('Annonce introuvable sur ce hackathon.');
    }

    const updated = await this.prisma.hackathonAnnouncement.update({
      where: { id: announcementId },
      data: { isHidden },
      include: { translations: true },
    });

    await this.auditService.record({
      actorId: userId,
      action: isHidden ? 'ANNOUNCEMENT_HIDDEN' : 'ANNOUNCEMENT_RESTORED',
      targetType: 'HackathonAnnouncement',
      targetId: announcementId,
      reason: reason?.trim(),
      ipAddress,
    });

    return updated;
  }
}
