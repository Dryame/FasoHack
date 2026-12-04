import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FileScanStatus,
  GlobalRole,
  HackathonStatus,
  OrganizationStatus,
  ParticipationStatus,
  Prisma,
  ProjectVisibility,
  SubmissionStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { ClamAvService } from '../../shared/security/clamav.service';
import { StorageService } from '../../shared/storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import {
  CreateSubmissionDto,
  RequestFileUploadDto,
  UpdateProjectVisibilityDto,
  UpsertProjectDto,
} from './dto/project.dto';

const MAX_PROJECT_BYTES = 500 * 1024 * 1024;
const BYTES_PER_MB = 1024 * 1024;

const FORMAT_MIME_ALLOWLIST: Record<string, readonly string[]> = {
  pdf: ['application/pdf'],
  zip: ['application/zip', 'application/x-zip-compressed'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  mp4: ['video/mp4'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  md: ['text/markdown', 'text/plain'],
  txt: ['text/plain'],
};

const ACTIVE_PARTICIPATION_STATUSES: readonly ParticipationStatus[] = [
  ParticipationStatus.REGISTERED,
  ParticipationStatus.ACCEPTED,
];

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly clamAv: ClamAvService,
  ) {}

  // PRJ-01 : Création ou mise à jour du projet rattaché à une participation (RG34, RG37, RG53)
  async upsertProject(
    actorId: string,
    actorRole: GlobalRole,
    participationId: string,
    dto: UpsertProjectDto,
    ipAddress?: string,
  ) {
    this.authz.assertNotSuperAdminPrivateAccess(actorRole);
    const participation = await this.loadParticipationContext(participationId);
    const perms = await this.authz.getTeamPermissions(actorId, participation.teamId);

    if (!perms.has('project.manage')) {
      throw new ForbiddenException('Permission project.manage requise.');
    }
    this.assertParticipationWritable(participation);

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const existing = await tx.project.findUnique({ where: { participationId } });
      if (existing && existing.visibility === ProjectVisibility.PRIVATE && !perms.has('project.view_private')) {
        throw new ForbiddenException('RG82: Permission project.view_private requise sur un projet privé.');
      }

      const project = existing
        ? await tx.project.update({
            where: { id: existing.id },
            data: {
              title: dto.title.trim(),
              description: dto.description.trim(),
              license: dto.license?.trim() ?? existing.license,
            },
          })
        : await tx.project.create({
            data: {
              participationId,
              title: dto.title.trim(),
              description: dto.description.trim(),
              license: dto.license?.trim() ?? null,
              visibility: ProjectVisibility.PRIVATE,
            },
          });

      await this.audit.record(
        {
          actorId,
          action: existing ? 'PROJECT_UPDATED' : 'PROJECT_CREATED',
          targetType: 'Project',
          targetId: project.id,
          organizationId: participation.hackathon.organizationId,
          ipAddress,
        },
        tx,
      );

      return project;
    });
  }

  // PRJ-06 : Changement de visibilité (RG37, RG38, RG82)
  async updateVisibility(
    actorId: string,
    actorRole: GlobalRole,
    projectId: string,
    dto: UpdateProjectVisibilityDto,
    ipAddress?: string,
  ) {
    this.authz.assertNotSuperAdminPrivateAccess(actorRole);

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
        include: {
          participation: { include: { hackathon: { select: { organizationId: true } } } },
        },
      });
      if (!project) {
        throw new NotFoundException('Projet introuvable ou inaccessible.');
      }

      const perms = await this.authz.getTeamPermissions(actorId, project.participation.teamId);
      if (!perms.has('project.visibility')) {
        throw new ForbiddenException('Permission project.visibility requise.');
      }

      const updated = await tx.project.update({
        where: { id: project.id },
        data: { visibility: dto.visibility },
      });

      await this.audit.record(
        {
          actorId,
          action: 'PROJECT_VISIBILITY_CHANGED',
          targetType: 'Project',
          targetId: project.id,
          organizationId: project.participation.hackathon.organizationId,
          metadata: { previous: project.visibility, next: dto.visibility },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  // Lecture protégée d'un projet (RLS appliquée pour RG38, RG53, RG82)
  async getProjectById(actorId: string, actorRole: GlobalRole, projectId: string) {
    this.authz.assertNotSuperAdminPrivateAccess(actorRole);

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
        include: {
          submissions: {
            orderBy: { version: 'desc' },
            include: {
              author: {
                select: {
                  id: true,
                  profile: { select: { firstName: true, lastName: true } },
                },
              },
              files: true,
            },
          },
        },
      });
      if (!project) {
        throw new NotFoundException('Projet introuvable ou accès refusé.');
      }
      return project;
    });
  }

  // PRJ-02 / PRJ-03 : Dépôt d'une soumission versionnée (RG35, RG36, RG81)
  async createSubmission(
    actorId: string,
    actorRole: GlobalRole,
    projectId: string,
    dto: CreateSubmissionDto,
    ipAddress?: string,
  ) {
    this.authz.assertNotSuperAdminPrivateAccess(actorRole);

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
        include: {
          participation: {
            include: {
              hackathon: { include: { organization: { select: { status: true } } } },
            },
          },
        },
      });
      if (!project) {
        throw new NotFoundException('Projet introuvable ou accès refusé.');
      }

      const perms = await this.authz.getTeamPermissions(actorId, project.participation.teamId);
      if (!perms.has('submission.create')) {
        throw new ForbiddenException('Permission submission.create requise.');
      }
      this.assertSubmissionWindowOpen(project.participation);

      const latest = await tx.submission.findFirst({
        where: { projectId: project.id },
        orderBy: { version: 'desc' },
        select: { version: true },
      });
      const nextVersion = (latest?.version ?? 0) + 1;

      const submission = await tx.submission.create({
        data: {
          projectId: project.id,
          authorId: actorId,
          version: nextVersion,
          title: dto.title.trim(),
          description: dto.description.trim(),
          codeRepoUrl: dto.codeRepoUrl ?? null,
          demoUrl: dto.demoUrl ?? null,
          status: SubmissionStatus.SUBMITTED,
        },
      });

      await tx.participation.update({
        where: { id: project.participationId },
        data: { submissionStatus: SubmissionStatus.SUBMITTED },
      });

      await this.audit.record(
        {
          actorId,
          action: 'SUBMISSION_CREATED',
          targetType: 'Submission',
          targetId: submission.id,
          organizationId: project.participation.hackathon.organizationId,
          metadata: { projectId: project.id, version: nextVersion },
          ipAddress,
        },
        tx,
      );

      return submission;
    });
  }

  // PRJ-04 / PRJ-10 : Demande d'URL signée PUT après contrôle taille, nombre, format et quota
  async requestFileUploadUrl(
    actorId: string,
    actorRole: GlobalRole,
    submissionId: string,
    dto: RequestFileUploadDto,
  ) {
    this.authz.assertNotSuperAdminPrivateAccess(actorRole);

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const submission = await tx.submission.findUnique({
        where: { id: submissionId },
        include: {
          files: true,
          project: {
            include: {
              participation: {
                include: {
                  hackathon: { include: { organization: { select: { status: true } } } },
                },
              },
            },
          },
        },
      });
      if (!submission) {
        throw new NotFoundException('Soumission introuvable ou accès refusé.');
      }

      const participation = submission.project.participation;
      const perms = await this.authz.getTeamPermissions(actorId, participation.teamId);
      if (!perms.has('submission.create')) {
        throw new ForbiddenException('Permission submission.create requise.');
      }
      if (submission.lockedAt !== null || submission.status === SubmissionStatus.LOCKED) {
        throw new BadRequestException('RG83: Cette soumission est verrouillée.');
      }
      this.assertSubmissionWindowOpen(participation);

      await this.assertFileQuotasAndFormat(tx, submission, participation.hackathon, dto);

      const safeExt = path.extname(dto.fileName).toLowerCase().replace(/[^.a-z0-9]/g, '');
      const storageKey = `projects/${submission.projectId}/submissions/${submission.id}/${randomUUID()}${safeExt}`;
      const signed = await this.storage.createSignedUploadUrl(storageKey, dto.mimeType, dto.sizeBytes);

      const fileRecord = await tx.submissionFile.create({
        data: {
          submissionId: submission.id,
          fileName: path.basename(dto.fileName).slice(0, 200),
          mimeType: dto.mimeType,
          sizeBytes: dto.sizeBytes,
          storageKey,
          scanStatus: FileScanStatus.PENDING,
        },
      });

      return { file: fileRecord, uploadUrl: signed.uploadUrl, expiresInSeconds: signed.expiresInSeconds };
    });
  }

  // PRJ-04 / RG39 : Vérification S3 + analyse antivirus ClamAV après téléversement
  async confirmFileUpload(
    actorId: string,
    actorRole: GlobalRole,
    fileId: string,
    ipAddress?: string,
  ) {
    this.authz.assertNotSuperAdminPrivateAccess(actorRole);

    const fileContext = await this.prisma.runWithRlsContext(
      { userId: actorId, globalRole: actorRole },
      async (tx) => {
        const file = await tx.submissionFile.findUnique({
          where: { id: fileId },
          include: {
            submission: {
              include: {
                project: {
                  include: {
                    participation: {
                      include: { hackathon: { select: { organizationId: true } } },
                    },
                  },
                },
              },
            },
          },
        });
        if (!file) {
          throw new NotFoundException('Fichier introuvable.');
        }
        const perms = await this.authz.getTeamPermissions(
          actorId,
          file.submission.project.participation.teamId,
        );
        if (!perms.has('submission.create')) {
          throw new ForbiddenException('Permission submission.create requise.');
        }
        return file;
      },
    );

    const head = await this.storage.getObjectMetadata(fileContext.storageKey);
    if (head.sizeBytes <= 0 || head.sizeBytes > fileContext.sizeBytes) {
      throw new BadRequestException('Taille du fichier stocké incohérente avec la déclaration.');
    }

    const buffer = await this.storage.getObjectBuffer(fileContext.storageKey);
    const scanStatus = await this.clamAv.scanBuffer(buffer);

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const updated = await tx.submissionFile.update({
        where: { id: fileContext.id },
        data: { scanStatus, sizeBytes: head.sizeBytes },
      });

      if (scanStatus === FileScanStatus.INFECTED) {
        await this.audit.record(
          {
            actorId,
            action: 'SUBMISSION_FILE_INFECTED',
            targetType: 'SubmissionFile',
            targetId: updated.id,
            organizationId: fileContext.submission.project.participation.hackathon.organizationId,
            ipAddress,
          },
          tx,
        );
      }
      return updated;
    });
  }

  // RG39 : Téléchargement uniquement après scan CLEAN et selon la visibilité RLS
  async getFileDownloadUrl(actorId: string | null, actorRole: GlobalRole | 'ANONYMOUS', fileId: string) {
    if (actorRole === GlobalRole.SUPER_ADMIN) {
      throw new ForbiddenException('RG53: Le super-administrateur ne peut pas télécharger les fichiers de projet.');
    }

    const file = await this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) =>
      tx.submissionFile.findUnique({ where: { id: fileId } }),
    );
    if (!file) {
      throw new NotFoundException('Fichier introuvable ou accès refusé.');
    }
    if (file.scanStatus !== FileScanStatus.CLEAN) {
      throw new ForbiddenException(
        "RG39: Fichier inaccessible tant que l'analyse antivirus n'est pas validée.",
      );
    }

    return this.storage.createSignedDownloadUrl(file.storageKey, file.fileName);
  }

  // PRJ-07 : Galerie publique des projets d'un hackathon après publication des résultats (RG38)
  async listPublicHackathonProjects(hackathonId: string) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
      select: { id: true, resultsPublished: true },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (!hackathon.resultsPublished) {
      return [];
    }

    return this.prisma.runWithRlsContext({ userId: null, globalRole: 'ANONYMOUS' }, async (tx) =>
      tx.project.findMany({
        where: {
          visibility: ProjectVisibility.PUBLIC,
          isHidden: false,
          deletedAt: null,
          participation: { hackathonId },
        },
        select: {
          id: true,
          title: true,
          description: true,
          license: true,
          createdAt: true,
          participation: {
            select: {
              id: true,
              team: { select: { id: true, name: true } },
              laureates: {
                where: { deletedAt: null },
                select: {
                  rank: true,
                  isTiedRank: true,
                  prize: { select: { id: true, translations: true } },
                },
              },
            },
          },
          submissions: {
            orderBy: { version: 'desc' },
            take: 1,
            select: {
              id: true,
              version: true,
              title: true,
              description: true,
              codeRepoUrl: true,
              demoUrl: true,
              submittedAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  // PRJ-08 : Page publique d'un projet (aucune coordonnée personnelle publiée)
  async getPublicProject(projectId: string) {
    return this.prisma.runWithRlsContext({ userId: null, globalRole: 'ANONYMOUS' }, async (tx) => {
      const project = await tx.project.findFirst({
        where: {
          id: projectId,
          visibility: ProjectVisibility.PUBLIC,
          isHidden: false,
          deletedAt: null,
        },
        select: {
          id: true,
          title: true,
          description: true,
          license: true,
          participation: {
            select: {
              hackathonId: true,
              team: { select: { id: true, name: true } },
              members: {
                where: { leftAt: null },
                select: {
                  user: {
                    select: {
                      profile: { select: { firstName: true, lastName: true, isPubliclyVisible: true } },
                    },
                  },
                },
              },
              laureates: {
                where: { deletedAt: null },
                select: {
                  rank: true,
                  isTiedRank: true,
                  prize: { select: { id: true, translations: true } },
                },
              },
            },
          },
          submissions: {
            orderBy: { version: 'desc' },
            take: 1,
            select: {
              id: true,
              version: true,
              title: true,
              description: true,
              codeRepoUrl: true,
              demoUrl: true,
              submittedAt: true,
              files: {
                where: { scanStatus: FileScanStatus.CLEAN },
                select: { id: true, fileName: true, mimeType: true, sizeBytes: true },
              },
            },
          },
        },
      });
      if (!project) {
        throw new NotFoundException('Projet public introuvable ou résultats non encore publiés.');
      }
      return {
        ...project,
        participation: {
          ...project.participation,
          members: project.participation.members.map((m) => {
            const profile = m.user.profile;
            const visible = profile?.isPubliclyVisible !== false;
            return {
              user: {
                profile: visible
                  ? profile
                  : { firstName: 'Participant', lastName: 'Anonyme', isPubliclyVisible: false },
              },
            };
          }),
        },
      };
    });
  }

  // PRJ-11 / ADM-08 : Liste des projets d’un hackathon pour modération organisateur (RG53)
  async listOrganizerHackathonProjects(actorId: string, actorRole: GlobalRole, hackathonId: string) {
    this.authz.assertNotSuperAdminPrivateAccess(actorRole);
    const perms = await this.authz.getHackathonPermissions(actorId, hackathonId);
    if (!perms.has('hackathon.monitor') && !perms.has('hackathon.update')) {
      throw new ForbiddenException('Permissions insuffisantes pour modérer les projets de ce hackathon.');
    }

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) =>
      tx.project.findMany({
        where: { deletedAt: null, participation: { hackathonId } },
        select: {
          id: true,
          title: true,
          visibility: true,
          isHidden: true,
          createdAt: true,
          participation: {
            select: {
              id: true,
              submissionStatus: true,
              team: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  // PRJ-11 / ADM-08 : Masquer / réafficher un projet public sur le portail
  async setProjectModeration(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
    projectId: string,
    isHidden: boolean,
    reason?: string,
    ipAddress?: string,
  ) {
    this.authz.assertNotSuperAdminPrivateAccess(actorRole);
    const perms = await this.authz.getHackathonPermissions(actorId, hackathonId);
    if (!perms.has('hackathon.monitor') && !perms.has('hackathon.update')) {
      throw new ForbiddenException('Permissions insuffisantes pour modérer ce projet.');
    }

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const existing = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null, participation: { hackathonId } },
        select: { id: true, isHidden: true },
      });
      if (!existing) {
        throw new NotFoundException('Projet introuvable sur ce hackathon.');
      }

      const updated = await tx.project.update({
        where: { id: projectId },
        data: { isHidden },
        select: { id: true, title: true, visibility: true, isHidden: true },
      });

      await this.audit.record(
        {
          actorId,
          action: isHidden ? 'PROJECT_PUBLIC_HIDDEN' : 'PROJECT_PUBLIC_RESTORED',
          targetType: 'Project',
          targetId: projectId,
          reason: reason?.trim(),
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  // ADM-10 / RG53 : Métadonnées uniquement pour le super-administrateur (jamais le contenu privé)
  async getModerationMetadata(hackathonId?: string) {
    return this.prisma.runWithRlsContext(
      { userId: null, globalRole: GlobalRole.SUPER_ADMIN },
      async (tx) => {
        if (hackathonId) {
          return tx.$queryRaw`
            SELECT id, participation_id, visibility, is_hidden, created_at, deleted_at, hackathon_id, team_id, owner_user_id
            FROM v_project_moderation_metadata
            WHERE hackathon_id = ${hackathonId}::uuid
            ORDER BY created_at DESC
          `;
        }
        return tx.$queryRaw`
          SELECT id, participation_id, visibility, is_hidden, created_at, deleted_at, hackathon_id, team_id, owner_user_id
          FROM v_project_moderation_metadata
          ORDER BY created_at DESC
          LIMIT 100
        `;
      },
    );
  }

  // RG83 : Verrouillage des soumissions à l'échéance (utilisé lors du passage en EVALUATION)
  async lockSubmissionsAtDeadline(hackathonId: string, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    const now = new Date();
    await client.$executeRaw`
      UPDATE participations
      SET submission_status = 'NOT_SUBMITTED_AFTER_DEADLINE'
      WHERE hackathon_id = ${hackathonId}::uuid
        AND status IN ('REGISTERED', 'ACCEPTED')
        AND submission_status = 'NOT_SUBMITTED'
    `;
    await client.$executeRaw`
      UPDATE submissions s
      SET status = 'LOCKED', locked_at = ${now}
      FROM projects p
      JOIN participations part ON part.id = p.participation_id
      WHERE s.project_id = p.id
        AND part.hackathon_id = ${hackathonId}::uuid
        AND s.status = 'SUBMITTED'
        AND s.locked_at IS NULL
    `;
  }

  private async loadParticipationContext(participationId: string) {
    const participation = await this.prisma.participation.findUnique({
      where: { id: participationId },
      include: {
        hackathon: { include: { organization: { select: { status: true } } } },
      },
    });
    if (!participation) {
      throw new NotFoundException('Participation introuvable.');
    }
    return participation;
  }

  private assertParticipationWritable(participation: {
    status: ParticipationStatus;
    hackathon: {
      status: HackathonStatus;
      isSuspended: boolean;
      organization: { status: OrganizationStatus };
    };
  }): void {
    if (!ACTIVE_PARTICIPATION_STATUSES.includes(participation.status)) {
      throw new BadRequestException("La participation n'est pas active.");
    }
    if (
      participation.hackathon.isSuspended ||
      participation.hackathon.organization.status === OrganizationStatus.SUSPENDED
    ) {
      throw new ForbiddenException('RG67: Ce hackathon ou son organisation est suspendu.');
    }
    if (
      participation.hackathon.status === HackathonStatus.CANCELLED ||
      participation.hackathon.status === HackathonStatus.ARCHIVED
    ) {
      throw new BadRequestException('Ce hackathon est annulé ou archivé.');
    }
  }

  private assertSubmissionWindowOpen(participation: {
    status: ParticipationStatus;
    hackathon: {
      status: HackathonStatus;
      submissionDeadline: Date | null;
      isSuspended: boolean;
      organization: { status: OrganizationStatus };
    };
  }): void {
    this.assertParticipationWritable(participation);
    if (participation.hackathon.status !== HackathonStatus.IN_PROGRESS) {
      throw new BadRequestException('RG36: Le dépôt est autorisé uniquement pendant la phase en cours.');
    }
    if (
      participation.hackathon.submissionDeadline &&
      new Date() > participation.hackathon.submissionDeadline
    ) {
      throw new BadRequestException("RG36: L'échéance de soumission est dépassée.");
    }
  }

  private async assertFileQuotasAndFormat(
    tx: Prisma.TransactionClient,
    submission: { projectId: string; files: Array<{ id: string }> },
    hackathon: {
      maxFilesPerSubmission: number;
      maxFileSizeMb: number;
      allowedFileFormats: string[];
    },
    dto: RequestFileUploadDto,
  ): Promise<void> {
    if (submission.files.length >= hackathon.maxFilesPerSubmission) {
      throw new BadRequestException(
        `RG81: Nombre maximal de fichiers par soumission atteint (${hackathon.maxFilesPerSubmission}).`,
      );
    }

    const maxBytes = hackathon.maxFileSizeMb * BYTES_PER_MB;
    if (dto.sizeBytes > maxBytes) {
      throw new BadRequestException(
        `RG81: Taille maximale par fichier dépassée (${hackathon.maxFileSizeMb} Mo).`,
      );
    }

    const extension = path.extname(dto.fileName).replace('.', '').toLowerCase();
    const allowedFormats = hackathon.allowedFileFormats.map((f) => f.toLowerCase());
    if (!extension || !allowedFormats.includes(extension)) {
      throw new BadRequestException(`RG39: Format de fichier non autorisé (.${extension}).`);
    }

    const allowedMimes = FORMAT_MIME_ALLOWLIST[extension] ?? [];
    if (!allowedMimes.includes(dto.mimeType.toLowerCase())) {
      throw new BadRequestException(`RG39: Type MIME invalide pour l'extension .${extension}.`);
    }

    const totalAggregate = await tx.submissionFile.aggregate({
      where: { submission: { projectId: submission.projectId } },
      _sum: { sizeBytes: true },
    });
    const usedBytes = totalAggregate._sum.sizeBytes ?? 0;
    if (usedBytes + dto.sizeBytes > MAX_PROJECT_BYTES) {
      throw new BadRequestException('Quota global du projet dépassé (500 Mo maximum).');
    }
  }
}
