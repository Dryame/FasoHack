import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  HackathonMemberRole,
  HackathonStatus,
  OrganizationStatus,
  ParticipationStatus,
  SupportRequestStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { RealtimeService } from '../realtime/realtime.service';
import { CreateSupportRequestDto, ResolveSupportRequestDto } from './dto/support.dto';

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  // SUI-07 : Création d'une demande de support par une équipe participante
  async createRequest(
    actorId: string,
    hackathonId: string,
    participationId: string,
    dto: CreateSupportRequestDto,
  ) {
    const participation = await this.prisma.participation.findFirst({
      where: { id: participationId, hackathonId },
      include: { hackathon: { include: { organization: { select: { status: true } } } } },
    });
    if (!participation) {
      throw new NotFoundException('Participation introuvable.');
    }
    if (
      participation.hackathon.isSuspended ||
      participation.hackathon.organization.status === OrganizationStatus.SUSPENDED
    ) {
      throw new ForbiddenException('RG67: Ce hackathon est suspendu.');
    }
    if (
      participation.hackathon.status === HackathonStatus.CANCELLED ||
      participation.hackathon.status === HackathonStatus.ARCHIVED
    ) {
      throw new BadRequestException('Ce hackathon est annulé ou archivé.');
    }
    if (
      participation.status !== ParticipationStatus.REGISTERED &&
      participation.status !== ParticipationStatus.ACCEPTED
    ) {
      throw new BadRequestException('Seules les équipes inscrites ou acceptées peuvent ouvrir une demande.');
    }

    const member = await this.prisma.participationMember.findFirst({
      where: { participationId, hackathonId, userId: actorId, leftAt: null },
    });
    if (!member) {
      throw new ForbiddenException("Vous n'êtes pas membre actif de cette participation.");
    }

    const request = await this.prisma.supportRequest.create({
      data: {
        hackathonId,
        participationId,
        authorId: actorId,
        status: SupportRequestStatus.OPEN,
        subject: dto.subject.trim(),
        message: dto.message.trim(),
      },
    });

    this.realtime.broadcastSupportEvent(hackathonId, participationId, 'support:created', request);
    return request;
  }

  // Prise en charge par un mentor ou organisateur (OPEN -> IN_PROGRESS)
  async claimRequest(actorId: string, hackathonId: string, requestId: string) {
    const { staffMember, request } = await this.assertStaffCanHandle(actorId, hackathonId, requestId);
    if (request.status !== SupportRequestStatus.OPEN) {
      throw new BadRequestException('Seule une demande ouverte peut être prise en charge.');
    }

    const updated = await this.prisma.supportRequest.update({
      where: { id: requestId },
      data: {
        status: SupportRequestStatus.IN_PROGRESS,
        assignedMentorId: staffMember?.id ?? null,
      },
    });

    this.realtime.broadcastSupportEvent(hackathonId, request.participationId, 'support:updated', updated);
    return updated;
  }

  // Résolution par le mentor assigné ou l'organisateur (IN_PROGRESS -> RESOLVED)
  async resolveRequest(
    actorId: string,
    hackathonId: string,
    requestId: string,
    dto: ResolveSupportRequestDto,
  ) {
    const { staffMember, isOrganizer, request } = await this.assertStaffCanHandle(
      actorId,
      hackathonId,
      requestId,
    );
    if (request.status !== SupportRequestStatus.IN_PROGRESS) {
      throw new BadRequestException('La demande doit être en cours de traitement.');
    }
    if (
      !isOrganizer &&
      request.assignedMentorId !== null &&
      request.assignedMentorId !== staffMember?.id
    ) {
      throw new ForbiddenException('Cette demande est déjà assignée à un autre mentor.');
    }

    const updated = await this.prisma.supportRequest.update({
      where: { id: requestId },
      data: {
        status: SupportRequestStatus.RESOLVED,
        resolutionNote: dto.resolutionNote.trim(),
        resolvedAt: new Date(),
      },
    });

    await this.audit.record({
      actorId,
      action: 'SUPPORT_REQUEST_RESOLVED',
      targetType: 'SupportRequest',
      targetId: requestId,
    });

    this.realtime.broadcastSupportEvent(hackathonId, request.participationId, 'support:resolved', updated);
    return updated;
  }

  // Annulation par l'équipe tant que la demande est OPEN
  async cancelRequest(actorId: string, hackathonId: string, requestId: string) {
    const request = await this.prisma.supportRequest.findFirst({
      where: { id: requestId, hackathonId },
    });
    if (!request) {
      throw new NotFoundException('Demande de support introuvable.');
    }
    if (request.status !== SupportRequestStatus.OPEN) {
      throw new BadRequestException("Seule une demande encore ouverte peut être annulée par l'équipe.");
    }

    const member = await this.prisma.participationMember.findFirst({
      where: { participationId: request.participationId, hackathonId, userId: actorId, leftAt: null },
    });
    if (!member) {
      throw new ForbiddenException("Vous n'appartenez pas à cette participation.");
    }

    const updated = await this.prisma.supportRequest.update({
      where: { id: requestId },
      data: { status: SupportRequestStatus.CANCELLED },
    });

    this.realtime.broadcastSupportEvent(hackathonId, request.participationId, 'support:cancelled', updated);
    return updated;
  }

  async listRequests(actorId: string, hackathonId: string) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }

    const [hackPerms, orgPerms, mentorRecord, participantMember] = await Promise.all([
      this.authz.getHackathonPermissions(actorId, hackathonId),
      this.authz.getOrganizationPermissions(actorId, hackathon.organizationId),
      this.prisma.hackathonMember.findUnique({
        where: { hackathonId_userId_role: { hackathonId, userId: actorId, role: HackathonMemberRole.MENTOR } },
      }),
      this.prisma.participationMember.findFirst({
        where: { hackathonId, userId: actorId, leftAt: null },
      }),
    ]);

    if (hackPerms.has('hackathon.monitor') || orgPerms.has('organisation.members.manage')) {
      return this.prisma.supportRequest.findMany({
        where: { hackathonId },
        orderBy: { createdAt: 'desc' },
      });
    }

    // §3.5 : Un mentor ne voit que les demandes ouvertes à prendre en charge ou qui lui sont assignées
    if (mentorRecord && hackPerms.has('support.handle')) {
      return this.prisma.supportRequest.findMany({
        where: {
          hackathonId,
          OR: [{ assignedMentorId: mentorRecord.id }, { assignedMentorId: null, status: SupportRequestStatus.OPEN }],
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    if (participantMember) {
      return this.prisma.supportRequest.findMany({
        where: { hackathonId, participationId: participantMember.participationId },
        orderBy: { createdAt: 'desc' },
      });
    }

    throw new ForbiddenException('Accès refusé aux demandes de support.');
  }

  private async assertStaffCanHandle(actorId: string, hackathonId: string, requestId: string) {
    const [hackathon, request] = await Promise.all([
      this.prisma.hackathon.findFirst({
        where: { id: hackathonId, deletedAt: null },
        include: { organization: { select: { status: true } } },
      }),
      this.prisma.supportRequest.findFirst({ where: { id: requestId, hackathonId } }),
    ]);
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (!request) {
      throw new NotFoundException('Demande de support introuvable.');
    }
    if (hackathon.isSuspended || hackathon.organization.status === OrganizationStatus.SUSPENDED) {
      throw new ForbiddenException('RG67: Ce hackathon est suspendu.');
    }

    const [hackPerms, orgPerms, mentorRecord] = await Promise.all([
      this.authz.getHackathonPermissions(actorId, hackathonId),
      this.authz.getOrganizationPermissions(actorId, hackathon.organizationId),
      this.prisma.hackathonMember.findUnique({
        where: { hackathonId_userId_role: { hackathonId, userId: actorId, role: HackathonMemberRole.MENTOR } },
      }),
    ]);

    const isOrganizer =
      hackPerms.has('hackathon.monitor') || orgPerms.has('organisation.members.manage');
    const canHandle = isOrganizer || hackPerms.has('support.handle');
    if (!canHandle) {
      throw new ForbiddenException('Permission support.handle requise.');
    }

    return { staffMember: mentorRecord, isOrganizer, request };
  }
}
