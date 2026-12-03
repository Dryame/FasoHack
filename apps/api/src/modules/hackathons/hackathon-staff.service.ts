import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { HackathonMemberRole, HackathonStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { AssignHackathonStaffDto, UpdateEvaluationConfigDto } from './dto/hackathon.dto';
import { HackathonsService } from './hackathons.service';

const ROLE_CODE_MAP: Readonly<Record<HackathonMemberRole, string>> = {
  [HackathonMemberRole.ORGANIZER]: 'HACKATHON_DELEGATE_ORGANIZER',
  [HackathonMemberRole.JURY]: 'HACKATHON_JURY',
  [HackathonMemberRole.MENTOR]: 'HACKATHON_MENTOR',
};

const WEIGHT_SUM_TARGET = 100;

@Injectable()
export class HackathonStaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hackathonsService: HackathonsService,
    private readonly authorizationService: AuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async assignStaff(actorId: string, hackathonId: string, dto: AssignHackathonStaffDto, ipAddress?: string) {
    const hackathon = await this.hackathonsService.assertEditable(actorId, hackathonId, 'hackathon.staff.manage');
    const actorPerms = await this.authorizationService.getHackathonPermissions(actorId, hackathonId);

    // RG33 : Un participant actif ne peut pas être nommé organisateur, jury ou mentor
    const activeParticipant = await this.prisma.participationMember.count({
      where: { hackathonId, userId: dto.userId, leftAt: null },
    });
    if (activeParticipant > 0) {
      throw new BadRequestException('RG33: Un participant du hackathon ne peut pas devenir staff.');
    }

    const role = await this.prisma.contextualRole.findUnique({
      where: { code: ROLE_CODE_MAP[dto.role] },
      include: { permissions: { include: { permission: true } } },
    });
    if (!role) {
      throw new NotFoundException('Rôle contextuel hackathon introuvable.');
    }

    const extraCodes = dto.permissionCodes ?? [];
    // RG65 : L anti-escalade porte sur les privilèges organisateur ou permissions supplémentaires explicites ;
    // un titulaire de hackathon.staff.manage peut désigner un jury ou mentor (Annexe B).
    if (dto.role === HackathonMemberRole.ORGANIZER) {
      this.authorizationService.assertNoEscalation(actorPerms, [
        ...role.permissions.map((rp) => rp.permission.code),
        ...extraCodes,
      ]);
    } else if (extraCodes.length > 0) {
      this.authorizationService.assertNoEscalation(actorPerms, extraCodes);
    }

    const extraPermissions = extraCodes.length
      ? await this.prisma.permission.findMany({ where: { code: { in: extraCodes } } })
      : [];

    return this.prisma.$transaction(async (tx) => {
      const member = await tx.hackathonMember.upsert({
        where: { hackathonId_userId_role: { hackathonId, userId: dto.userId, role: dto.role } },
        update: { contextualRoleId: role.id },
        create: { hackathonId, userId: dto.userId, role: dto.role, contextualRoleId: role.id },
      });

      await tx.hackathonMemberPermission.deleteMany({ where: { memberId: member.id } });
      if (extraPermissions.length > 0) {
        await tx.hackathonMemberPermission.createMany({
          data: extraPermissions.map((p) => ({ memberId: member.id, permissionId: p.id })),
        });
      }

      await this.auditService.record(
        {
          actorId,
          action: 'HACKATHON_STAFF_ASSIGNED',
          targetType: 'HackathonMember',
          targetId: member.id,
          organizationId: hackathon.organizationId,
          ipAddress,
        },
        tx,
      );
      return member;
    });
  }

  async removeStaff(actorId: string, hackathonId: string, memberId: string, ipAddress?: string) {
    const hackathon = await this.hackathonsService.assertEditable(actorId, hackathonId, 'hackathon.staff.manage');
    const actorPerms = await this.authorizationService.getHackathonPermissions(actorId, hackathonId);

    const target = await this.prisma.hackathonMember.findUnique({
      where: { id: memberId },
      include: {
        contextualRole: { include: { permissions: { include: { permission: true } } } },
        permissions: { include: { permission: true } },
      },
    });
    if (!target || target.hackathonId !== hackathonId) {
      throw new NotFoundException('Membre du hackathon introuvable.');
    }

    // RG65 : Anti-escalade au retrait
    const targetCodes = [
      ...target.contextualRole.permissions.map((rp) => rp.permission.code),
      ...target.permissions.map((p) => p.permission.code),
    ];
    this.authorizationService.assertNoEscalation(actorPerms, targetCodes);

    if (target.contextualRole.code === 'HACKATHON_LEAD_ORGANIZER') {
      const leadCount = await this.prisma.hackathonMember.count({
        where: { hackathonId, contextualRole: { code: 'HACKATHON_LEAD_ORGANIZER' } },
      });
      if (leadCount <= 1) {
        throw new BadRequestException("Impossible de retirer le dernier organisateur principal du hackathon.");
      }
    }

    await this.prisma.hackathonMember.delete({ where: { id: memberId } });
    await this.auditService.record({
      actorId,
      action: 'HACKATHON_STAFF_REMOVED',
      targetType: 'HackathonMember',
      targetId: memberId,
      organizationId: hackathon.organizationId,
      ipAddress,
    });
    return { message: 'Membre retiré du hackathon.' };
  }

  async updateEvaluationConfig(
    actorId: string,
    hackathonId: string,
    dto: UpdateEvaluationConfigDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.hackathonsService.assertEditable(actorId, hackathonId, 'hackathon.criteria.manage');

    // RG40 : Critères, quorum et affectation verrouillés dès le début de l'évaluation
    const lockedStatuses: readonly HackathonStatus[] = [
      HackathonStatus.EVALUATION,
      HackathonStatus.CLOSED,
      HackathonStatus.RESULTS_PUBLISHED,
    ];
    if (lockedStatuses.includes(hackathon.status)) {
      throw new BadRequestException("RG40: La configuration d'évaluation est verrouillée.");
    }

    const totalWeight = dto.criteria.reduce((sum, item) => sum + item.weightPercent, 0);
    if (totalWeight !== WEIGHT_SUM_TARGET) {
      throw new BadRequestException(`HAC-06: La somme des pondérations doit être égale à ${WEIGHT_SUM_TARGET}%.`);
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.hackathon.update({
        where: { id: hackathonId },
        data: { juryQuorum: dto.juryQuorum, juryAssignmentMode: dto.juryAssignmentMode },
      });

      await tx.evaluationCriterion.deleteMany({ where: { hackathonId } });
      for (const criterion of dto.criteria) {
        await tx.evaluationCriterion.create({
          data: {
            hackathonId,
            weightPercent: criterion.weightPercent,
            tieBreakerOrder: criterion.tieBreakerOrder,
            translations: { createMany: { data: criterion.translations } },
          },
        });
      }

      await this.auditService.record(
        {
          actorId,
          action: 'HACKATHON_EVALUATION_CONFIG_UPDATED',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          ipAddress,
        },
        tx,
      );
      return { message: "Configuration d'évaluation enregistrée." };
    });
  }
}
