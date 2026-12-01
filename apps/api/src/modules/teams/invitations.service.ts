import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GlobalRole,
  HackathonStatus,
  InvitationStatus,
  ParticipationStatus,
  TeamMemberStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { CreateInvitationDto } from './dto/team.dto';

const ACTIVE_PARTICIPATIONS: readonly ParticipationStatus[] = [
  ParticipationStatus.REGISTERED,
  ParticipationStatus.WAITLISTED,
  ParticipationStatus.ACCEPTED,
];

const CLOSED_STATUSES: readonly HackathonStatus[] = [
  HackathonStatus.CLOSED,
  HackathonStatus.RESULTS_PUBLISHED,
  HackathonStatus.ARCHIVED,
  HackathonStatus.CANCELLED,
];

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly authorizationService: AuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async createInvitation(actorId: string, teamId: string, dto: CreateInvitationDto) {
    const perms = await this.authorizationService.getTeamPermissions(actorId, teamId);
    if (!perms.has('team.invite')) {
      throw new ForbiddenException('Permission team.invite requise.');
    }
    const expiresAt = new Date(dto.expiresAt);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
      throw new BadRequestException("La date d'expiration doit être dans le futur.");
    }

    const rawToken = this.cryptoService.generateSecureToken(32);
    const invitation = await this.prisma.invitation.create({
      data: {
        teamId,
        createdById: actorId,
        tokenHash: this.cryptoService.hashToken(rawToken),
        maxUses: dto.maxUses,
        expiresAt,
      },
      select: { id: true, maxUses: true, currentUses: true, expiresAt: true, status: true, createdAt: true },
    });

    return { invitation, token: rawToken };
  }

  async listTeamInvitations(userId: string, teamId: string) {
    const perms = await this.authorizationService.getTeamPermissions(userId, teamId);
    if (!perms.has('team.invite')) {
      throw new ForbiddenException('Permission team.invite requise.');
    }
    return this.prisma.invitation.findMany({
      where: { teamId },
      include: { usages: { select: { userId: true, usedAt: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeInvitation(actorId: string, teamId: string, invitationId: string) {
    const perms = await this.authorizationService.getTeamPermissions(actorId, teamId);
    if (!perms.has('team.invite')) {
      throw new ForbiddenException('Permission team.invite requise.');
    }
    const result = await this.prisma.invitation.updateMany({
      where: { id: invitationId, teamId, status: InvitationStatus.ACTIVE },
      data: { status: InvitationStatus.REVOKED, revokedAt: new Date() },
    });
    if (result.count === 0) {
      throw new NotFoundException('Invitation active introuvable.');
    }
    return { message: 'Invitation révoquée.' };
  }

  async preview(rawToken: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: this.cryptoService.hashToken(rawToken) },
      include: {
        team: {
          select: {
            id: true,
            name: true,
            deletedAt: true,
            participations: {
              where: { status: { in: [...ACTIVE_PARTICIPATIONS] } },
              include: { hackathon: { select: { id: true, slug: true, status: true } } },
            },
          },
        },
      },
    });
    if (!invitation || invitation.team.deletedAt !== null) {
      throw new NotFoundException('Invitation introuvable.');
    }
    const isUsable =
      invitation.status === InvitationStatus.ACTIVE &&
      invitation.expiresAt > new Date() &&
      invitation.currentUses < invitation.maxUses;

    return {
      isUsable,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      team: { id: invitation.team.id, name: invitation.team.name },
      hackathons: invitation.team.participations.map((p) => p.hackathon),
    };
  }

  // RG50, RG51, RG56, RG66 & RG88 : Acceptation transactionnelle avec contrôles complets
  async accept(userId: string, globalRole: GlobalRole, rawToken: string, ipAddress?: string) {
    this.authorizationService.assertNotSuperAdminTeamAction(globalRole);

    const tokenHash = this.cryptoService.hashToken(rawToken);
    const memberRole = await this.prisma.contextualRole.findUnique({ where: { code: 'TEAM_MEMBER' } });
    if (!memberRole) {
      throw new NotFoundException('Rôle système TEAM_MEMBER manquant.');
    }

    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "invitations" WHERE "token_hash" = ${tokenHash} FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException('Lien d’invitation invalide.');
      }

      const invitation = await tx.invitation.findUnique({
        where: { id: locked[0].id },
        include: { team: { include: { participations: { include: { hackathon: true } } } } },
      });
      if (!invitation || invitation.team.deletedAt !== null || invitation.team.isSuspended) {
        throw new BadRequestException('Équipe indisponible ou suspendue.');
      }

      this.assertInvitationUsable(invitation.status, invitation.expiresAt, invitation.currentUses, invitation.maxUses);

      const alreadyUsed = await tx.invitationUsage.findUnique({
        where: { invitationId_userId: { invitationId: invitation.id, userId } },
      });
      if (alreadyUsed) {
        throw new BadRequestException('Vous avez déjà utilisé ce lien d’invitation.');
      }

      const existingMembership = await tx.teamMember.findUnique({
        where: { teamId_userId: { teamId: invitation.teamId, userId } },
      });
      if (existingMembership?.status === TeamMemberStatus.ACTIVE) {
        throw new BadRequestException("Vous êtes déjà membre de cette équipe.");
      }

      const currentTeamSize = await tx.teamMember.count({
        where: { teamId: invitation.teamId, status: TeamMemberStatus.ACTIVE },
      });

      const activeParticipations = invitation.team.participations.filter((p) =>
        ACTIVE_PARTICIPATIONS.includes(p.status),
      );

      for (const part of activeParticipations) {
        if (CLOSED_STATUSES.includes(part.hackathon.status)) {
          throw new BadRequestException('RG88: Participation clôturée sur un hackathon de cette équipe.');
        }
        if (part.hackathon.teamSizeMax && currentTeamSize + 1 > part.hackathon.teamSizeMax) {
          throw new BadRequestException('RG88: Capacité maximale de l’équipe atteinte pour ce hackathon.');
        }
        const [otherTeamCount, staffCount] = await Promise.all([
          tx.participationMember.count({ where: { hackathonId: part.hackathonId, userId, leftAt: null } }),
          tx.hackathonMember.count({ where: { hackathonId: part.hackathonId, userId } }),
        ]);
        if (otherTeamCount > 0) {
          throw new BadRequestException('RG32/RG88: Vous participez déjà dans une autre équipe sur ce hackathon.');
        }
        if (staffCount > 0) {
          throw new ForbiddenException('RG33/RG88: Staff et participant cumulés interdits sur ce hackathon.');
        }
      }

      await tx.teamMember.upsert({
        where: { teamId_userId: { teamId: invitation.teamId, userId } },
        update: { status: TeamMemberStatus.ACTIVE, leftAt: null, contextualRoleId: memberRole.id },
        create: { teamId: invitation.teamId, userId, contextualRoleId: memberRole.id },
      });

      for (const part of activeParticipations) {
        await tx.participationMember.create({
          data: { participationId: part.id, hackathonId: part.hackathonId, userId },
        });
      }

      await tx.invitationUsage.create({ data: { invitationId: invitation.id, userId } });

      const nextUses = invitation.currentUses + 1;
      await tx.invitation.update({
        where: { id: invitation.id },
        data: {
          currentUses: nextUses,
          status: nextUses >= invitation.maxUses ? InvitationStatus.EXHAUSTED : InvitationStatus.ACTIVE,
        },
      });

      await this.auditService.record(
        {
          actorId: userId,
          action: 'TEAM_INVITATION_ACCEPTED',
          targetType: 'Team',
          targetId: invitation.teamId,
          ipAddress,
        },
        tx,
      );

      return { message: "Vous avez rejoint l'équipe.", teamId: invitation.teamId };
    });
  }

  private assertInvitationUsable(
    status: InvitationStatus,
    expiresAt: Date,
    currentUses: number,
    maxUses: number,
  ): void {
    if (status !== InvitationStatus.ACTIVE || expiresAt <= new Date() || currentUses >= maxUses) {
      throw new BadRequestException('Ce lien d’invitation est expiré, révoqué ou épuisé.');
    }
  }
}
