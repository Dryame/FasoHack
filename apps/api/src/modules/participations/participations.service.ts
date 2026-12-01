import {
  BadRequestException,
  ConflictException,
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
  ProfileType,
  TeamMemberStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import {
  CheckInParticipantDto,
  DecideParticipationDto,
  DisqualifyParticipationDto,
  ListParticipantsQueryDto,
  RegisterSoloDto,
  ValidateProfileDto,
} from './dto/participation.dto';

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
  teamSize: number;
  remainingSpots: number | null;
  wouldWaitlist: boolean;
}

const OCCUPIED_STATUSES: readonly ParticipationStatus[] = [
  ParticipationStatus.REGISTERED,
  ParticipationStatus.ACCEPTED,
];

const ACTIVE_PARTICIPATION_STATUSES: readonly ParticipationStatus[] = [
  ParticipationStatus.REGISTERED,
  ParticipationStatus.WAITLISTED,
  ParticipationStatus.ACCEPTED,
];

const CLOSED_PHASES: readonly HackathonStatus[] = [
  HackathonStatus.CLOSED,
  HackathonStatus.RESULTS_PUBLISHED,
  HackathonStatus.ARCHIVED,
  HackathonStatus.CANCELLED,
];

@Injectable()
export class ParticipationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
  ) {}

  // PAR-01 : Vérification d'admissibilité (RG27, RG28, RG32, RG33, RG69, RG70)
  async checkEligibility(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
    teamId: string,
  ): Promise<EligibilityResult> {
    this.authz.assertNotSuperAdminTeamAction(actorRole);
    const permissions = await this.authz.getTeamPermissions(actorId, teamId);
    if (!permissions.has('team.register')) {
      throw new ForbiddenException("Vous n'avez pas le droit d'inscrire cette équipe.");
    }

    const [hackathon, team, occupiedCount] = await Promise.all([
      this.prisma.hackathon.findFirst({
        where: { id: hackathonId, deletedAt: null },
        include: { organization: { select: { status: true } } },
      }),
      this.prisma.team.findFirst({
        where: { id: teamId, deletedAt: null },
        include: {
          members: {
            where: { status: TeamMemberStatus.ACTIVE },
            include: { user: { include: { profile: true } } },
          },
        },
      }),
      this.prisma.participation.count({
        where: { hackathonId, status: { in: [...OCCUPIED_STATUSES] } },
      }),
    ]);

    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (!team) {
      throw new NotFoundException('Équipe introuvable.');
    }

    const reasons = await this.collectIneligibilityReasons(hackathon, team);
    const remainingSpots =
      hackathon.maxTeams === null ? null : Math.max(0, hackathon.maxTeams - occupiedCount);
    const wouldWaitlist = remainingSpots !== null && remainingSpots === 0;

    return {
      eligible: reasons.length === 0,
      reasons,
      teamSize: team.members.length,
      remainingSpots,
      wouldWaitlist,
    };
  }

  // PAR-02 : Inscription d'une équipe avec verrou pessimiste sur la capacité (RG26, RG58, RG69)
  async registerTeam(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
    teamId: string,
    ipAddress?: string,
  ) {
    this.authz.assertNotSuperAdminTeamAction(actorRole);
    const permissions = await this.authz.getTeamPermissions(actorId, teamId);
    if (!permissions.has('team.register')) {
      throw new ForbiddenException("Permission team.register requise pour inscrire l'équipe.");
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM hackathons WHERE id = ${hackathonId}::uuid FOR UPDATE`;

      const hackathon = await tx.hackathon.findFirst({
        where: { id: hackathonId, deletedAt: null },
        include: { organization: { select: { status: true } } },
      });
      if (!hackathon) {
        throw new NotFoundException('Hackathon introuvable.');
      }

      const team = await tx.team.findFirst({
        where: { id: teamId, deletedAt: null },
        include: {
          members: {
            where: { status: TeamMemberStatus.ACTIVE },
            include: { user: { include: { profile: true } } },
          },
        },
      });
      if (!team) {
        throw new NotFoundException('Équipe introuvable.');
      }

      const reasons = await this.collectIneligibilityReasons(hackathon, team, tx);
      if (reasons.length > 0) {
        throw new BadRequestException(reasons.join(' '));
      }

      const occupied = await tx.participation.count({
        where: { hackathonId, status: { in: [...OCCUPIED_STATUSES] } },
      });
      const status =
        hackathon.maxTeams !== null && occupied >= hackathon.maxTeams
          ? ParticipationStatus.WAITLISTED
          : ParticipationStatus.REGISTERED;

      const existing = await tx.participation.findUnique({
        where: { teamId_hackathonId: { teamId, hackathonId } },
      });

      const participation = existing
        ? await this.reactivateWithdrawnParticipation(tx, existing.id, status, team.members)
        : await this.createFreshParticipation(tx, hackathonId, teamId, status, team.members);

      await this.audit.record(
        {
          actorId,
          action: status === ParticipationStatus.WAITLISTED ? 'PARTICIPATION_WAITLISTED' : 'PARTICIPATION_REGISTERED',
          targetType: 'Participation',
          targetId: participation.id,
          organizationId: hackathon.organizationId,
          metadata: { hackathonId, teamId, status },
          ipAddress,
        },
        tx,
      );

      return participation;
    });
  }

  // EQP-04 : Inscription solo atomique (crée une équipe d'un membre + inscrit)
  async registerSolo(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
    dto: RegisterSoloDto,
    ipAddress?: string,
  ) {
    this.authz.assertNotSuperAdminTeamAction(actorRole);

    const team = await this.prisma.$transaction(async (tx) => {
      const [user, ownerRole] = await Promise.all([
        tx.user.findUnique({ where: { id: actorId }, include: { profile: true } }),
        tx.contextualRole.findUnique({ where: { code: 'TEAM_OWNER' } }),
      ]);
      if (!user) {
        throw new NotFoundException('Utilisateur introuvable.');
      }
      if (!ownerRole) {
        throw new NotFoundException('Rôle TEAM_OWNER introuvable.');
      }

      const defaultName = user.profile
        ? `Solo - ${user.profile.firstName} ${user.profile.lastName}`.slice(0, 80)
        : `Solo - ${actorId.slice(0, 8)}`;

      return tx.team.create({
        data: {
          name: dto.teamName?.trim() || defaultName,
          members: {
            create: {
              userId: actorId,
              contextualRoleId: ownerRole.id,
              isOwner: true,
              status: TeamMemberStatus.ACTIVE,
            },
          },
        },
      });
    });

    return this.registerTeam(actorId, actorRole, hackathonId, team.id, ipAddress);
  }

  // PAR-03 / PAR-04 : Décision organisateur (acceptation ou rejet motivé, RG59, RG69)
  async decideParticipation(
    actorId: string,
    hackathonId: string,
    participationId: string,
    dto: DecideParticipationDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.assertOrganizerPermission(
      actorId,
      hackathonId,
      'hackathon.participants.manage',
    );

    if (!dto.accept && (!dto.reason || dto.reason.trim().length < 5)) {
      throw new BadRequestException('RG59: Un motif explicite est obligatoire pour rejeter une participation.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM hackathons WHERE id = ${hackathonId}::uuid FOR UPDATE`;

      const participation = await tx.participation.findFirst({
        where: { id: participationId, hackathonId },
      });
      if (!participation) {
        throw new NotFoundException('Participation introuvable.');
      }
      if (
        participation.status !== ParticipationStatus.REGISTERED &&
        participation.status !== ParticipationStatus.WAITLISTED
      ) {
        throw new BadRequestException('Cette participation ne peut plus être décidée dans son état actuel.');
      }

      if (dto.accept && participation.status === ParticipationStatus.WAITLISTED) {
        const occupied = await tx.participation.count({
          where: { hackathonId, status: { in: [...OCCUPIED_STATUSES] } },
        });
        if (hackathon.maxTeams !== null && occupied >= hackathon.maxTeams) {
          throw new ConflictException('RG69: Aucune place disponible pour sortir cette équipe de la liste d’attente.');
        }
      }

      const now = new Date();
      const nextStatus = dto.accept ? ParticipationStatus.ACCEPTED : ParticipationStatus.REJECTED;
      const updated = await tx.participation.update({
        where: { id: participationId },
        data: {
          status: nextStatus,
          decidedById: actorId,
          decidedAt: now,
          decisionReason: dto.reason?.trim() ?? null,
          ...(dto.accept
            ? {
                profileValidatedById: actorId,
                profileValidatedAt: now,
                profileProofUrl: dto.profileProofUrl ?? participation.profileProofUrl,
              }
            : {}),
        },
      });

      if (!dto.accept) {
        await tx.participationMember.updateMany({
          where: { participationId, leftAt: null },
          data: { leftAt: now },
        });
      }

      await this.audit.record(
        {
          actorId,
          action: dto.accept ? 'PARTICIPATION_ACCEPTED' : 'PARTICIPATION_REJECTED',
          targetType: 'Participation',
          targetId: participationId,
          organizationId: hackathon.organizationId,
          reason: dto.reason?.trim(),
          metadata: { previousStatus: participation.status, nextStatus },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  // RG84 : Validation ou refus explicite du profil d'une participation
  async validateProfile(
    actorId: string,
    hackathonId: string,
    participationId: string,
    dto: ValidateProfileDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.assertOrganizerPermission(
      actorId,
      hackathonId,
      'hackathon.participants.manage',
    );
    if (!dto.approved && (!dto.reason || dto.reason.trim().length < 5)) {
      throw new BadRequestException('RG84: Un motif est obligatoire en cas de refus de profil.');
    }

    return this.prisma.$transaction(async (tx) => {
      const participation = await tx.participation.findFirst({
        where: { id: participationId, hackathonId },
      });
      if (!participation) {
        throw new NotFoundException('Participation introuvable.');
      }
      if (!ACTIVE_PARTICIPATION_STATUSES.includes(participation.status)) {
        throw new BadRequestException('Participation non active.');
      }

      const now = new Date();
      const updated = await tx.participation.update({
        where: { id: participationId },
        data: dto.approved
          ? {
              profileValidatedById: actorId,
              profileValidatedAt: now,
              profileProofUrl: dto.profileProofUrl ?? participation.profileProofUrl,
            }
          : {
              status: ParticipationStatus.REJECTED,
              decidedById: actorId,
              decidedAt: now,
              decisionReason: dto.reason?.trim(),
            },
      });

      if (!dto.approved) {
        await tx.participationMember.updateMany({
          where: { participationId, leftAt: null },
          data: { leftAt: now },
        });
      }

      await this.audit.record(
        {
          actorId,
          action: dto.approved ? 'PARTICIPATION_PROFILE_VALIDATED' : 'PARTICIPATION_PROFILE_REJECTED',
          targetType: 'Participation',
          targetId: participationId,
          organizationId: hackathon.organizationId,
          reason: dto.reason?.trim(),
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  // PAR-05 : Retrait volontaire par l'équipe avant la clôture
  async withdraw(actorId: string, hackathonId: string, participationId: string, ipAddress?: string) {
    const participation = await this.prisma.participation.findFirst({
      where: { id: participationId, hackathonId },
      include: { hackathon: { include: { organization: { select: { status: true } } } } },
    });
    if (!participation) {
      throw new NotFoundException('Participation introuvable.');
    }

    const permissions = await this.authz.getTeamPermissions(actorId, participation.teamId);
    if (!permissions.has('team.register')) {
      throw new ForbiddenException('Permission team.register requise pour retirer la participation.');
    }
    if (CLOSED_PHASES.includes(participation.hackathon.status)) {
      throw new BadRequestException('RG30: Retrait impossible après la clôture du hackathon.');
    }
    if (!ACTIVE_PARTICIPATION_STATUSES.includes(participation.status)) {
      throw new BadRequestException('Cette participation est déjà clôturée ou retirée.');
    }

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.participation.update({
        where: { id: participationId },
        data: { status: ParticipationStatus.WITHDRAWN },
      });

      await tx.participationMember.updateMany({
        where: { participationId, leftAt: null },
        data: { leftAt: now },
      });

      await this.audit.record(
        {
          actorId,
          action: 'PARTICIPATION_WITHDRAWN',
          targetType: 'Participation',
          targetId: participationId,
          organizationId: participation.hackathon.organizationId,
          metadata: { hackathonId, teamId: participation.teamId },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  // PAR-09 : Disqualification motivée d'une participation par l'organisateur
  async disqualify(
    actorId: string,
    hackathonId: string,
    participationId: string,
    dto: DisqualifyParticipationDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.assertOrganizerPermission(
      actorId,
      hackathonId,
      'hackathon.participants.manage',
    );

    return this.prisma.$transaction(async (tx) => {
      const participation = await tx.participation.findFirst({
        where: { id: participationId, hackathonId },
      });
      if (!participation) {
        throw new NotFoundException('Participation introuvable.');
      }
      if (!ACTIVE_PARTICIPATION_STATUSES.includes(participation.status)) {
        throw new BadRequestException('Participation déjà inactive.');
      }

      const now = new Date();
      const updated = await tx.participation.update({
        where: { id: participationId },
        data: {
          status: ParticipationStatus.REJECTED,
          decidedById: actorId,
          decidedAt: now,
          decisionReason: `DISQUALIFIED: ${dto.reason.trim()}`,
        },
      });

      await tx.participationMember.updateMany({
        where: { participationId, leftAt: null },
        data: { leftAt: now },
      });

      await this.audit.record(
        {
          actorId,
          action: 'PARTICIPATION_DISQUALIFIED',
          targetType: 'Participation',
          targetId: participationId,
          organizationId: hackathon.organizationId,
          reason: dto.reason.trim(),
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  // PAR-08 : Check-in présentiel informatif (sans effet sur le statut de participation)
  async checkIn(
    actorId: string,
    hackathonId: string,
    dto: CheckInParticipantDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.assertOrganizerPermission(
      actorId,
      hackathonId,
      'hackathon.checkin.manage',
    );

    const activeMembership = await this.prisma.participationMember.findFirst({
      where: {
        hackathonId,
        userId: dto.userId,
        leftAt: null,
        participation: { status: { in: [...OCCUPIED_STATUSES] } },
      },
    });
    if (!activeMembership) {
      throw new BadRequestException("Ce participant n'appartient à aucune participation active de ce hackathon.");
    }

    const checkin = await this.prisma.checkin.upsert({
      where: { hackathonId_userId: { hackathonId, userId: dto.userId } },
      update: { checkedInById: actorId, checkedInAt: new Date() },
      create: {
        hackathonId,
        userId: dto.userId,
        checkedInById: actorId,
      },
    });

    await this.audit.record({
      actorId,
      action: 'PARTICIPANT_CHECKED_IN',
      targetType: 'Checkin',
      targetId: checkin.id,
      organizationId: hackathon.organizationId,
      metadata: { hackathonId, participantUserId: dto.userId },
      ipAddress,
    });

    return checkin;
  }

  // PAR-07 : Liste filtrable des participations pour l'organisateur
  async listParticipants(
    actorId: string,
    hackathonId: string,
    query: ListParticipantsQueryDto,
  ) {
    await this.assertOrganizerAnyPermission(actorId, hackathonId, [
      'hackathon.participants.manage',
      'hackathon.monitor',
    ]);

    const search = query.search?.trim();
    const participations = await this.prisma.participation.findMany({
      where: {
        hackathonId,
        ...(query.status ? { status: query.status } : {}),
        ...(search
          ? {
              OR: [
                { team: { name: { contains: search, mode: 'insensitive' } } },
                {
                  members: {
                    some: {
                      leftAt: null,
                      user: {
                        profile: {
                          OR: [
                            { firstName: { contains: search, mode: 'insensitive' } },
                            { lastName: { contains: search, mode: 'insensitive' } },
                          ],
                        },
                      },
                    },
                  },
                },
              ],
            }
          : {}),
        ...(query.profileType || query.city
          ? {
              members: {
                some: {
                  leftAt: null,
                  user: {
                    profile: {
                      ...(query.profileType ? { profileType: query.profileType } : {}),
                      ...(query.city ? { city: { contains: query.city, mode: 'insensitive' } } : {}),
                    },
                  },
                },
              },
            }
          : {}),
      },
      include: {
        team: { select: { id: true, name: true } },
        members: {
          where: { leftAt: null },
          include: {
            user: {
              select: {
                id: true,
                profile: {
                  select: {
                    firstName: true,
                    lastName: true,
                    profileType: true,
                    city: true,
                    institution: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { registeredAt: 'asc' },
    });

    return participations;
  }

  // PAR-07 : Export CSV minimal protégé contre l'injection de formules
  async exportParticipantsCsv(
    actorId: string,
    hackathonId: string,
    query: ListParticipantsQueryDto,
  ): Promise<string> {
    const rows = await this.listParticipants(actorId, hackathonId, query);
    const header = [
      'participation_id',
      'team_name',
      'status',
      'submission_status',
      'registered_at',
      'members',
      'profiles',
      'cities',
    ].join(',');

    const lines = rows.map((row) => {
      const memberNames = row.members
        .map((m) =>
          m.user.profile ? `${m.user.profile.firstName} ${m.user.profile.lastName}` : m.user.id,
        )
        .join(' | ');
      const profiles = row.members
        .map((m) => m.user.profile?.profileType ?? '')
        .filter(Boolean)
        .join(' | ');
      const cities = row.members
        .map((m) => m.user.profile?.city ?? '')
        .filter(Boolean)
        .join(' | ');

      return [
        this.escapeCsvCell(row.id),
        this.escapeCsvCell(row.team.name),
        this.escapeCsvCell(row.status),
        this.escapeCsvCell(row.submissionStatus),
        this.escapeCsvCell(row.registeredAt.toISOString()),
        this.escapeCsvCell(memberNames),
        this.escapeCsvCell(profiles),
        this.escapeCsvCell(cities),
      ].join(',');
    });

    return [header, ...lines].join('\n');
  }

  private async collectIneligibilityReasons(
    hackathon: {
      id: string;
      status: HackathonStatus;
      isSuspended: boolean;
      allowedProfiles: ProfileType[];
      teamSizeMin: number | null;
      teamSizeMax: number | null;
      organization: { status: OrganizationStatus };
    },
    team: {
      id: string;
      isSuspended: boolean;
      members: Array<{
        userId: string;
        user: { profile: { profileType: ProfileType } | null };
      }>;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<string[]> {
    const client = tx ?? this.prisma;
    const reasons: string[] = [];

    if (hackathon.status !== HackathonStatus.REGISTRATION_OPEN) {
      reasons.push("Les inscriptions ne sont pas ouvertes pour ce hackathon.");
    }
    if (hackathon.isSuspended || hackathon.organization.status === OrganizationStatus.SUSPENDED) {
      reasons.push('RG67: Ce hackathon ou son organisation est suspendu.');
    }
    if (team.isSuspended) {
      reasons.push('Cette équipe est suspendue.');
    }

    const existing = await client.participation.findUnique({
      where: { teamId_hackathonId: { teamId: team.id, hackathonId: hackathon.id } },
    });
    if (existing && existing.status !== ParticipationStatus.WITHDRAWN) {
      reasons.push("RG26: L'équipe possède déjà une participation active ou clôturée sur ce hackathon.");
    }

    const teamSize = team.members.length;
    if (teamSize === 0) {
      reasons.push("L'équipe ne compte aucun membre actif.");
    }
    if (hackathon.teamSizeMin !== null && teamSize < hackathon.teamSizeMin) {
      reasons.push(`RG70: Taille minimale requise (${hackathon.teamSizeMin} membre(s)).`);
    }
    if (hackathon.teamSizeMax !== null && teamSize > hackathon.teamSizeMax) {
      reasons.push(`RG28: Taille maximale autorisée dépassée (${hackathon.teamSizeMax} membre(s)).`);
    }

    const hasAllowedProfile = team.members.some(
      (m) => m.user.profile && hackathon.allowedProfiles.includes(m.user.profile.profileType),
    );
    if (!hasAllowedProfile) {
      reasons.push('RG27: Aucun membre ne possède un profil admis par ce hackathon.');
    }

    const memberIds = team.members.map((m) => m.userId);
    if (memberIds.length > 0) {
      const [otherParticipation, staffRole] = await Promise.all([
        client.participationMember.findFirst({
          where: {
            hackathonId: hackathon.id,
            userId: { in: memberIds },
            leftAt: null,
            participation: { teamId: { not: team.id } },
          },
        }),
        client.hackathonMember.findFirst({
          where: { hackathonId: hackathon.id, userId: { in: memberIds } },
        }),
      ]);

      if (otherParticipation) {
        reasons.push('RG32: Un membre participe déjà avec une autre équipe sur ce hackathon.');
      }
      if (staffRole) {
        reasons.push('RG33: Un membre exerce déjà un rôle organisateur, jury ou mentor sur ce hackathon.');
      }
    }

    return reasons;
  }

  private async createFreshParticipation(
    tx: Prisma.TransactionClient,
    hackathonId: string,
    teamId: string,
    status: ParticipationStatus,
    members: Array<{ userId: string }>,
  ) {
    return tx.participation.create({
      data: {
        hackathonId,
        teamId,
        status,
        members: {
          createMany: {
            data: members.map((m) => ({
              hackathonId,
              userId: m.userId,
            })),
          },
        },
      },
      include: { members: true },
    });
  }

  private async reactivateWithdrawnParticipation(
    tx: Prisma.TransactionClient,
    participationId: string,
    status: ParticipationStatus,
    members: Array<{ userId: string }>,
  ) {
    const participation = await tx.participation.update({
      where: { id: participationId },
      data: {
        status,
        registeredAt: new Date(),
        decidedById: null,
        decidedAt: null,
        decisionReason: null,
      },
    });
    await tx.participationMember.deleteMany({ where: { participationId } });
    await tx.participationMember.createMany({
      data: members.map((m) => ({
        participationId,
        hackathonId: participation.hackathonId,
        userId: m.userId,
      })),
    });
    return participation;
  }

  private async assertOrganizerPermission(
    actorId: string,
    hackathonId: string,
    permissionCode: string,
  ) {
    return this.assertOrganizerAnyPermission(actorId, hackathonId, [permissionCode]);
  }

  private async assertOrganizerAnyPermission(
    actorId: string,
    hackathonId: string,
    permissionCodes: readonly string[],
  ) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
      include: { organization: { select: { status: true } } },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (hackathon.isSuspended || hackathon.organization.status === OrganizationStatus.SUSPENDED) {
      throw new ForbiddenException('RG67: Action bloquée car le hackathon ou son organisation est suspendu.');
    }

    const [hackPerms, orgPerms] = await Promise.all([
      this.authz.getHackathonPermissions(actorId, hackathonId),
      this.authz.getOrganizationPermissions(actorId, hackathon.organizationId),
    ]);

    const hasHackPerm = permissionCodes.some((code) => hackPerms.has(code));
    const isOrgAdmin = orgPerms.has('organisation.members.manage');

    if (!hasHackPerm && !isOrgAdmin) {
      throw new ForbiddenException("Droits d'organisation insuffisants sur ce hackathon.");
    }
    return hackathon;
  }

  private escapeCsvCell(raw: string): string {
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
}
