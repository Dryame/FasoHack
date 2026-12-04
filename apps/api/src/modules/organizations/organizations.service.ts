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
  ProfileType,
  SubmissionStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import {
  AddOrganizationMemberDto,
  CreateOrganizationDto,
  UpdateOrganizationDto,
  UpdateOrganizationMemberPermissionsDto,
} from './dto/organization.dto';

const ADMIN_ROLE_CODE = 'ORG_ADMIN';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async create(userId: string, dto: CreateOrganizationDto, ipAddress?: string) {
    // RG54 & AUT-04 : Seul un client_admin avec 2FA actif crée une organisation
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { globalRole: true, twoFactorEnabled: true },
    });
    if (!user || user.globalRole !== GlobalRole.CLIENT_ADMIN || !user.twoFactorEnabled) {
      throw new ForbiddenException('Un compte client_admin avec 2FA activé est requis.');
    }

    const adminRole = await this.prisma.contextualRole.findUnique({ where: { code: ADMIN_ROLE_CODE } });
    if (!adminRole) {
      throw new NotFoundException('Rôle système ORG_ADMIN manquant.');
    }

    const slug = this.generateSlug(dto.name);

    return this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: dto.name.trim(),
          slug,
          type: dto.type,
          description: dto.description?.trim() ?? null,
          logoUrl: dto.logoUrl ?? null,
          contactEmail: dto.contactEmail?.toLowerCase() ?? null,
          websiteUrl: dto.websiteUrl ?? null,
          members: { create: { userId, contextualRoleId: adminRole.id } },
        },
      });

      await this.auditService.record(
        {
          actorId: userId,
          action: 'ORGANIZATION_CREATED',
          targetType: 'Organization',
          targetId: organization.id,
          organizationId: organization.id,
          ipAddress,
        },
        tx,
      );
      return organization;
    });
  }

  async findMine(userId: string) {
    return this.prisma.organization.findMany({
      where: { members: { some: { userId } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findPublicBySlug(slug: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug },
      include: {
        hackathons: {
          where: { deletedAt: null, status: { notIn: [HackathonStatus.DRAFT] } },
          include: { translations: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!organization) {
      throw new NotFoundException('Organisation introuvable.');
    }
    return organization;
  }

  async update(userId: string, organizationId: string, dto: UpdateOrganizationDto, ipAddress?: string) {
    await this.assertCanManageOrganization(userId, organizationId);
    await this.assertOrganizationNotSuspended(organizationId);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.organization.update({
        where: { id: organizationId },
        data: {
          name: dto.name?.trim(),
          type: dto.type,
          description: dto.description?.trim(),
          logoUrl: dto.logoUrl,
          contactEmail: dto.contactEmail?.toLowerCase(),
          websiteUrl: dto.websiteUrl,
        },
      });

      await this.auditService.record(
        {
          actorId: userId,
          action: 'ORGANIZATION_UPDATED',
          targetType: 'Organization',
          targetId: organizationId,
          organizationId,
          ipAddress,
        },
        tx,
      );
      return updated;
    });
  }

  async addMember(
    actorId: string,
    organizationId: string,
    dto: AddOrganizationMemberDto,
    ipAddress?: string,
  ) {
    const actorPerms = await this.assertCanManageOrganization(actorId, organizationId);
    await this.assertOrganizationNotSuspended(organizationId);

    const role = await this.prisma.contextualRole.findUnique({
      where: { code: dto.roleCode },
      include: { permissions: { include: { permission: true } } },
    });
    if (!role) {
      throw new BadRequestException('Rôle contextuel invalide.');
    }

    const requestedCodes = [
      ...role.permissions.map((rp) => rp.permission.code),
      ...(dto.permissionCodes ?? []),
    ];
    this.authorizationService.assertNoEscalation(actorPerms, requestedCodes);

    const extraPermissions = await this.loadPermissionsByCodes(dto.permissionCodes ?? []);

    return this.prisma.$transaction(async (tx) => {
      const member = await tx.organizationMember.create({
        data: {
          organizationId,
          userId: dto.userId,
          contextualRoleId: role.id,
          permissions: {
            createMany: { data: extraPermissions.map((p) => ({ permissionId: p.id })) },
          },
        },
      });
      await this.auditService.record(
        {
          actorId,
          action: 'ORGANIZATION_MEMBER_ADDED',
          targetType: 'OrganizationMember',
          targetId: member.id,
          organizationId,
          ipAddress,
        },
        tx,
      );
      return member;
    });
  }

  async updateMemberPermissions(
    actorId: string,
    organizationId: string,
    memberId: string,
    dto: UpdateOrganizationMemberPermissionsDto,
    ipAddress?: string,
  ) {
    const actorPerms = await this.assertCanManageOrganization(actorId, organizationId);
    this.authorizationService.assertNoEscalation(actorPerms, dto.permissionCodes);

    const target = await this.prisma.organizationMember.findUnique({ where: { id: memberId } });
    if (!target || target.organizationId !== organizationId) {
      throw new NotFoundException("Membre de l'organisation introuvable.");
    }

    const permissions = await this.loadPermissionsByCodes(dto.permissionCodes);

    return this.prisma.$transaction(async (tx) => {
      await tx.organizationMemberPermission.deleteMany({ where: { memberId } });
      if (permissions.length > 0) {
        await tx.organizationMemberPermission.createMany({
          data: permissions.map((p) => ({ memberId, permissionId: p.id })),
        });
      }
      await this.auditService.record(
        {
          actorId,
          action: 'ORGANIZATION_MEMBER_PERMISSIONS_UPDATED',
          targetType: 'OrganizationMember',
          targetId: memberId,
          organizationId,
          ipAddress,
        },
        tx,
      );
      return { message: 'Permissions mises à jour.' };
    });
  }

  async removeMember(actorId: string, organizationId: string, memberId: string, ipAddress?: string) {
    await this.assertCanManageOrganization(actorId, organizationId);

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.organizationMember.findUnique({
        where: { id: memberId },
        include: { contextualRole: true },
      });
      if (!target || target.organizationId !== organizationId) {
        throw new NotFoundException("Membre de l'organisation introuvable.");
      }

      // RG10 : Une organisation conserve au moins un administrateur
      if (target.contextualRole.code === ADMIN_ROLE_CODE) {
        const adminsCount = await tx.organizationMember.count({
          where: { organizationId, contextualRole: { code: ADMIN_ROLE_CODE } },
        });
        if (adminsCount <= 1) {
          throw new BadRequestException("RG10: Impossible de retirer le dernier administrateur de l'organisation.");
        }
      }

      await tx.organizationMember.delete({ where: { id: memberId } });
      await this.auditService.record(
        {
          actorId,
          action: 'ORGANIZATION_MEMBER_REMOVED',
          targetType: 'OrganizationMember',
          targetId: memberId,
          organizationId,
          ipAddress,
        },
        tx,
      );
      return { message: 'Membre retiré.' };
    });
  }

  async listMembers(userId: string, organizationId: string) {
    const perms = await this.authorizationService.getOrganizationPermissions(userId, organizationId);
    if (!perms.has('organisation.members.manage') && !perms.has('organisation.audit.read')) {
      throw new ForbiddenException("Permissions insuffisantes sur l'organisation.");
    }

    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId },
      include: {
        user: { select: { id: true, profile: { select: { firstName: true, lastName: true, profileType: true } } } },
        contextualRole: { select: { code: true, label: true } },
        permissions: { include: { permission: { select: { code: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return {
      myPermissions: Array.from(perms),
      members: members.map((m) => ({
        id: m.id,
        userId: m.userId,
        createdAt: m.createdAt,
        contextualRole: m.contextualRole,
        permissions: m.permissions.map((p) => p.permission.code),
        user: {
          id: m.user.id,
          firstName: m.user.profile?.firstName ?? '',
          lastName: m.user.profile?.lastName ?? '',
          profileType: m.user.profile?.profileType ?? ProfileType.STUDENT,
        },
      })),
    };
  }

  // ORG-06 : Tableau de bord global de l’organisation (hackathons, inscriptions, soumissions)
  async getDashboardStats(userId: string, organizationId: string) {
    const perms = await this.authorizationService.getOrganizationPermissions(userId, organizationId);
    if (perms.size === 0) {
      throw new ForbiddenException("Accès refusé au tableau de bord de cette organisation.");
    }

    const [hackathons, uniqueMembers] = await Promise.all([
      this.prisma.hackathon.findMany({
        where: { organizationId, deletedAt: null },
        include: {
          translations: true,
          participations: {
            select: {
              id: true,
              status: true,
              submissionStatus: true,
            },
          },
          _count: { select: { members: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.participationMember.findMany({
        where: {
          leftAt: null,
          participation: { hackathon: { organizationId, deletedAt: null } },
        },
        distinct: ['userId'],
        select: { userId: true },
      }),
    ]);

    const byStatus: Record<string, number> = {};
    let totalParticipations = 0;
    let acceptedParticipations = 0;
    let waitlistedParticipations = 0;
    let submittedProjects = 0;

    const hackathonsSummary = hackathons.map((h) => {
      byStatus[h.status] = (byStatus[h.status] ?? 0) + 1;
      const accepted = h.participations.filter((p) => p.status === ParticipationStatus.ACCEPTED).length;
      const waitlisted = h.participations.filter((p) => p.status === ParticipationStatus.WAITLISTED).length;
      const submitted = h.participations.filter(
        (p) =>
          p.submissionStatus === SubmissionStatus.SUBMITTED ||
          p.submissionStatus === SubmissionStatus.LOCKED,
      ).length;

      totalParticipations += h.participations.length;
      acceptedParticipations += accepted;
      waitlistedParticipations += waitlisted;
      submittedProjects += submitted;

      return {
        id: h.id,
        slug: h.slug,
        status: h.status,
        title: h.translations[0]?.title ?? h.slug,
        participationsCount: h.participations.length,
        acceptedCount: accepted,
        waitlistedCount: waitlisted,
        submittedCount: submitted,
        staffCount: h._count.members,
      };
    });

    return {
      organizationId,
      totalHackathons: hackathons.length,
      byStatus,
      totalParticipations,
      acceptedParticipations,
      waitlistedParticipations,
      submittedProjects,
      uniqueParticipantsCount: uniqueMembers.length,
      hackathons: hackathonsSummary,
    };
  }

  async getAuditLogs(actorId: string, globalRole: GlobalRole, organizationId: string) {
    const perms = await this.authorizationService.getOrganizationPermissions(actorId, organizationId);
    if (!perms.has('organisation.audit.read')) {
      throw new ForbiddenException("Accès refusé au journal d'audit de cette organisation.");
    }

    // Défense en profondeur : exécution sous contexte RLS PostgreSQL
    return this.prisma.runWithRlsContext({ userId: actorId, globalRole }, (tx) =>
      tx.auditLog.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  private async assertCanManageOrganization(userId: string, organizationId: string): Promise<Set<string>> {
    const perms = await this.authorizationService.getOrganizationPermissions(userId, organizationId);
    if (!perms.has('organisation.members.manage')) {
      throw new ForbiddenException("Permissions insuffisantes sur l'organisation.");
    }
    return perms;
  }

  private async assertOrganizationNotSuspended(organizationId: string): Promise<void> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { status: true },
    });
    if (!org) {
      throw new NotFoundException('Organisation introuvable.');
    }
    if (org.status === OrganizationStatus.SUSPENDED) {
      throw new ForbiddenException('RG09: Organisation suspendue (lecture seule).');
    }
  }

  private async loadPermissionsByCodes(codes: string[]) {
    if (codes.length === 0) {
      return [];
    }
    const found = await this.prisma.permission.findMany({ where: { code: { in: codes } } });
    if (found.length !== new Set(codes).size) {
      throw new BadRequestException('Un ou plusieurs codes de permission sont invalides.');
    }
    return found;
  }

  private generateSlug(name: string): string {
    const base = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    return `${base}-${crypto.randomBytes(3).toString('hex')}`;
  }
}
