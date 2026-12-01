import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GlobalRole,
  HackathonStatus,
  ParticipationStatus,
  TeamMemberStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import {
  CreateTeamDto,
  TransferOwnershipDto,
  UpdateTeamDto,
  UpdateTeamMemberPermissionsDto,
} from './dto/team.dto';

const ACTIVE_PARTICIPATION_STATUSES: readonly ParticipationStatus[] = [
  ParticipationStatus.REGISTERED,
  ParticipationStatus.WAITLISTED,
  ParticipationStatus.ACCEPTED,
];

const FROZEN_HACKATHON_STATUSES: readonly HackathonStatus[] = [
  HackathonStatus.CLOSED,
  HackathonStatus.RESULTS_PUBLISHED,
  HackathonStatus.ARCHIVED,
];

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async create(userId: string, globalRole: GlobalRole, dto: CreateTeamDto, ipAddress?: string) {
    this.authorizationService.assertNotSuperAdminTeamAction(globalRole);

    const ownerRole = await this.prisma.contextualRole.findUnique({ where: { code: 'TEAM_OWNER' } });
    if (!ownerRole) {
      throw new NotFoundException('Rôle système TEAM_OWNER introuvable.');
    }

    return this.prisma.$transaction(async (tx) => {
      const team = await tx.team.create({
        data: {
          name: dto.name.trim(),
          description: dto.description?.trim() ?? null,
          isPublic: dto.isPublic ?? false,
          members: {
            create: { userId, contextualRoleId: ownerRole.id, isOwner: true },
          },
        },
        include: { members: true },
      });

      await this.auditService.record(
        { actorId: userId, action: 'TEAM_CREATED', targetType: 'Team', targetId: team.id, ipAddress },
        tx,
      );
      return team;
    });
  }

  async findMyTeams(userId: string) {
    return this.prisma.team.findMany({
      where: {
        deletedAt: null,
        members: { some: { userId, status: TeamMemberStatus.ACTIVE } },
      },
      include: {
        members: {
          where: { status: TeamMemberStatus.ACTIVE },
          include: { user: { select: { id: true, profile: true } }, contextualRole: true },
        },
        participations: { include: { hackathon: { select: { id: true, slug: true, status: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(userId: string, teamId: string) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        members: {
          where: { status: TeamMemberStatus.ACTIVE },
          include: { user: { select: { id: true, profile: true } }, contextualRole: true },
        },
        participations: true,
      },
    });
    if (!team || team.deletedAt !== null) {
      throw new NotFoundException('Équipe introuvable.');
    }
    const isActiveMember = team.members.some((m) => m.userId === userId);
    if (!isActiveMember && !team.isPublic) {
      throw new ForbiddenException('Accès réservé aux membres de cette équipe.');
    }
    return team;
  }

  async update(userId: string, teamId: string, dto: UpdateTeamDto) {
    await this.assertPermission(userId, teamId, 'team.update');
    return this.prisma.team.update({
      where: { id: teamId },
      data: { name: dto.name?.trim(), description: dto.description?.trim(), isPublic: dto.isPublic },
    });
  }

  // RG73 : Suppression logique interdite tant qu'une participation active existe
  async softDelete(userId: string, teamId: string, ipAddress?: string) {
    await this.assertPermission(userId, teamId, 'team.delete');

    const activeCount = await this.prisma.participation.count({
      where: { teamId, status: { in: [...ACTIVE_PARTICIPATION_STATUSES] } },
    });
    if (activeCount > 0) {
      throw new BadRequestException('RG73: Impossible de supprimer une équipe ayant une participation active.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.team.update({ where: { id: teamId }, data: { deletedAt: new Date() } });
      await this.auditService.record(
        { actorId: userId, action: 'TEAM_DELETED', targetType: 'Team', targetId: teamId, ipAddress },
        tx,
      );
    });
    return { message: 'Équipe supprimée.' };
  }

  // RG72 : Transfert manuel de propriété
  async transferOwnership(actorId: string, teamId: string, dto: TransferOwnershipDto, ipAddress?: string) {
    await this.assertPermission(actorId, teamId, 'team.transfer_owner');

    const [ownerRole, adminRole] = await Promise.all([
      this.prisma.contextualRole.findUnique({ where: { code: 'TEAM_OWNER' } }),
      this.prisma.contextualRole.findUnique({ where: { code: 'TEAM_ADMIN' } }),
    ]);
    if (!ownerRole || !adminRole) {
      throw new NotFoundException('Rôles système équipe manquants.');
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.teamMember.findUnique({
        where: { teamId_userId: { teamId, userId: dto.newOwnerUserId } },
      });
      if (!target || target.status !== TeamMemberStatus.ACTIVE) {
        throw new BadRequestException("Le destinataire doit être un membre actif de l'équipe.");
      }

      await tx.teamMember.updateMany({
        where: { teamId, isOwner: true, status: TeamMemberStatus.ACTIVE },
        data: { isOwner: false, contextualRoleId: adminRole.id },
      });

      await tx.teamMember.update({
        where: { id: target.id },
        data: { isOwner: true, contextualRoleId: ownerRole.id },
      });

      await this.auditService.record(
        {
          actorId,
          action: 'TEAM_OWNERSHIP_TRANSFERRED',
          targetType: 'Team',
          targetId: teamId,
          metadata: { newOwnerUserId: dto.newOwnerUserId },
          ipAddress,
        },
        tx,
      );
      return { message: 'Propriété transférée.' };
    });
  }

  async updateMemberPermissions(
    actorId: string,
    teamId: string,
    memberId: string,
    dto: UpdateTeamMemberPermissionsDto,
    ipAddress?: string,
  ) {
    const actorPerms = await this.assertPermission(actorId, teamId, 'team.permissions.manage');
    this.authorizationService.assertNoEscalation(actorPerms, dto.permissionCodes);

    const target = await this.prisma.teamMember.findUnique({ where: { id: memberId } });
    if (!target || target.teamId !== teamId || target.status !== TeamMemberStatus.ACTIVE) {
      throw new NotFoundException("Membre d'équipe introuvable.");
    }

    const permissions = dto.permissionCodes.length
      ? await this.prisma.permission.findMany({ where: { code: { in: dto.permissionCodes } } })
      : [];

    return this.prisma.$transaction(async (tx) => {
      if (dto.promoteToAdmin !== undefined && !target.isOwner) {
        const nextRoleCode = dto.promoteToAdmin ? 'TEAM_ADMIN' : 'TEAM_MEMBER';
        const role = await tx.contextualRole.findUnique({ where: { code: nextRoleCode } });
        if (role) {
          await tx.teamMember.update({ where: { id: memberId }, data: { contextualRoleId: role.id } });
        }
      }

      await tx.teamMemberPermission.deleteMany({ where: { memberId } });
      if (permissions.length > 0) {
        await tx.teamMemberPermission.createMany({
          data: permissions.map((p) => ({ memberId, permissionId: p.id })),
        });
      }

      await this.auditService.record(
        {
          actorId,
          action: 'TEAM_MEMBER_PERMISSIONS_UPDATED',
          targetType: 'TeamMember',
          targetId: memberId,
          ipAddress,
        },
        tx,
      );
      return { message: "Permissions du membre d'équipe mises à jour." };
    });
  }

  // RG70 & RG74 : Départ d'un membre jusqu'à la clôture, sous réserve de taille_min
  async leaveOrRemoveMember(actorId: string, teamId: string, targetUserId: string, ipAddress?: string) {
    if (actorId !== targetUserId) {
      await this.assertPermission(actorId, teamId, 'team.members.manage');
    }

    return this.prisma.$transaction(async (tx) => {
      const member = await tx.teamMember.findUnique({
        where: { teamId_userId: { teamId, userId: targetUserId } },
      });
      if (!member || member.status !== TeamMemberStatus.ACTIVE) {
        throw new NotFoundException('Membre actif introuvable.');
      }
      if (member.isOwner) {
        throw new BadRequestException('RG20: Transférez la propriété avant de quitter l’équipe.');
      }

      const activeMembersCount = await tx.teamMember.count({
        where: { teamId, status: TeamMemberStatus.ACTIVE },
      });

      const activeParticipations = await tx.participation.findMany({
        where: { teamId, status: { in: [...ACTIVE_PARTICIPATION_STATUSES] } },
        include: { hackathon: { select: { id: true, status: true, teamSizeMin: true } } },
      });

      for (const part of activeParticipations) {
        if (FROZEN_HACKATHON_STATUSES.includes(part.hackathon.status)) {
          throw new BadRequestException('RG30: Composition figée après la clôture du hackathon.');
        }
        if (part.hackathon.teamSizeMin && activeMembersCount - 1 < part.hackathon.teamSizeMin) {
          throw new BadRequestException(
            `RG70: Le départ ferait passer l'équipe sous la taille minimale (${part.hackathon.teamSizeMin}).`,
          );
        }
      }

      const nextStatus = actorId === targetUserId ? TeamMemberStatus.LEFT : TeamMemberStatus.REMOVED;
      await tx.teamMember.update({
        where: { id: member.id },
        data: { status: nextStatus, leftAt: new Date() },
      });

      await tx.participationMember.updateMany({
        where: { userId: targetUserId, participationId: { in: activeParticipations.map((p) => p.id) }, leftAt: null },
        data: { leftAt: new Date() },
      });

      await this.auditService.record(
        {
          actorId,
          action: actorId === targetUserId ? 'TEAM_MEMBER_LEFT' : 'TEAM_MEMBER_REMOVED',
          targetType: 'TeamMember',
          targetId: member.id,
          ipAddress,
        },
        tx,
      );
      return { message: 'Départ enregistré.' };
    });
  }

  private async assertPermission(userId: string, teamId: string, code: string): Promise<Set<string>> {
    const perms = await this.authorizationService.getTeamPermissions(userId, teamId);
    if (!perms.has(code)) {
      throw new ForbiddenException(`Permission équipe requise : ${code}`);
    }
    return perms;
  }
}
