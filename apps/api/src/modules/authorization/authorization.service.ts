import { ForbiddenException, Injectable } from '@nestjs/common';
import { GlobalRole, TeamMemberStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class AuthorizationService {
  constructor(private readonly prisma: PrismaService) {}

  async getOrganizationPermissions(userId: string, organizationId: string): Promise<Set<string>> {
    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      include: {
        contextualRole: { include: { permissions: { include: { permission: true } } } },
        permissions: { include: { permission: true } },
      },
    });
    if (!membership) {
      return new Set<string>();
    }
    return this.mergePermissionCodes(
      membership.contextualRole.permissions.map((rp) => rp.permission.code),
      membership.permissions.map((mp) => mp.permission.code),
    );
  }

  async getHackathonPermissions(userId: string, hackathonId: string): Promise<Set<string>> {
    const memberships = await this.prisma.hackathonMember.findMany({
      where: { hackathonId, userId },
      include: {
        contextualRole: { include: { permissions: { include: { permission: true } } } },
        permissions: { include: { permission: true } },
      },
    });
    const granted = new Set<string>();
    for (const member of memberships) {
      for (const rp of member.contextualRole.permissions) {
        granted.add(rp.permission.code);
      }
      for (const mp of member.permissions) {
        granted.add(mp.permission.code);
      }
    }
    return granted;
  }

  async getTeamPermissions(userId: string, teamId: string): Promise<Set<string>> {
    const membership = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId } },
      include: {
        contextualRole: { include: { permissions: { include: { permission: true } } } },
        permissions: { include: { permission: true } },
      },
    });
    if (!membership || membership.status !== TeamMemberStatus.ACTIVE) {
      return new Set<string>();
    }
    return this.mergePermissionCodes(
      membership.contextualRole.permissions.map((rp) => rp.permission.code),
      membership.permissions.map((mp) => mp.permission.code),
    );
  }

  // RG65 : Anti-escalade — interdit d'accorder ou retirer des permissions non détenues
  assertNoEscalation(actorPermissions: Set<string>, requestedPermissions: readonly string[]): void {
    for (const code of requestedPermissions) {
      if (!actorPermissions.has(code)) {
        throw new ForbiddenException(
          `RG65: Vous ne pouvez pas attribuer la permission "${code}" sans la détenir.`,
        );
      }
    }
  }

  // RG53 : Le super-administrateur ne consulte jamais le contenu d'un projet privé
  assertNotSuperAdminPrivateAccess(globalRole: GlobalRole): void {
    if (globalRole === GlobalRole.SUPER_ADMIN) {
      throw new ForbiddenException('RG53: Accès interdit aux projets privés pour le super-administrateur.');
    }
  }

  // RG66 : Le super-administrateur ne crée pas d'équipe et n'y participe pas
  assertNotSuperAdminTeamAction(globalRole: GlobalRole): void {
    if (globalRole === GlobalRole.SUPER_ADMIN) {
      throw new ForbiddenException('RG66: Un compte super-administrateur ne peut ni créer ni rejoindre une équipe.');
    }
  }

  // RG33 : Exclusion mutuelle entre staff d'un hackathon et participation active
  async assertNoHackathonRoleConflict(userId: string, hackathonId: string): Promise<void> {
    const [staffCount, activeParticipationCount] = await Promise.all([
      this.prisma.hackathonMember.count({ where: { hackathonId, userId } }),
      this.prisma.participationMember.count({ where: { hackathonId, userId, leftAt: null } }),
    ]);
    if (staffCount > 0 && activeParticipationCount > 0) {
      throw new ForbiddenException(
        'RG33: Cumul interdit entre participant et organisateur, jury ou mentor sur le même hackathon.',
      );
    }
  }

  private mergePermissionCodes(roleCodes: string[], explicitCodes: string[]): Set<string> {
    return new Set<string>([...roleCodes, ...explicitCodes]);
  }
}
