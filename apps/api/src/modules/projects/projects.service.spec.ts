import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  FileScanStatus,
  GlobalRole,
  HackathonStatus,
  OrganizationStatus,
  ParticipationStatus,
  ProjectVisibility,
  SubmissionStatus,
} from '@prisma/client';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { ClamAvService } from '../../shared/security/clamav.service';
import type { StorageService } from '../../shared/storage/storage.service';
import type { AuditService } from '../audit/audit.service';
import type { AuthorizationService } from '../authorization/authorization.service';
import { ProjectsService } from './projects.service';

describe('ProjectsService (RG35, RG36, RG38, RG39, RG53, RG81-83)', () => {
  const buildService = () => {
    const txMock = {
      project: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), findMany: jest.fn() },
      submission: { findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
      submissionFile: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), aggregate: jest.fn() },
      participation: { update: jest.fn() },
    };

    const prismaMock = {
      runWithRlsContext: jest.fn(async (_ctx: unknown, cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      hackathon: { findFirst: jest.fn() },
      participation: { findUnique: jest.fn() },
    } as unknown as PrismaService;

    const authzMock = {
      assertNotSuperAdminPrivateAccess: jest.fn((role: GlobalRole) => {
        if (role === GlobalRole.SUPER_ADMIN) {
          throw new ForbiddenException('RG53');
        }
      }),
      getTeamPermissions: jest.fn().mockResolvedValue(new Set(['project.manage', 'project.view_private', 'submission.create'])),
    } as unknown as AuthorizationService;

    const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const storageMock = {
      createSignedUploadUrl: jest.fn().mockResolvedValue({ uploadUrl: 'https://s3/put', expiresInSeconds: 900 }),
      createSignedDownloadUrl: jest.fn().mockResolvedValue({ downloadUrl: 'https://s3/get', expiresInSeconds: 300 }),
      getObjectMetadata: jest.fn().mockResolvedValue({ sizeBytes: 1024, contentType: 'application/pdf' }),
      getObjectBuffer: jest.fn().mockResolvedValue(Buffer.from('%PDF-1.4')),
    } as unknown as StorageService;
    const clamAvMock = {
      scanBuffer: jest.fn().mockResolvedValue(FileScanStatus.CLEAN),
    } as unknown as ClamAvService;

    return {
      service: new ProjectsService(prismaMock, authzMock, auditMock, storageMock, clamAvMock),
      prismaMock,
      txMock,
      clamAvMock,
    };
  };

  it('bloque tout accès du SUPER_ADMIN à un projet privé (RG53)', async () => {
    const { service } = buildService();
    await expect(
      service.getProjectById('admin-1', GlobalRole.SUPER_ADMIN, 'proj-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('incrémente la version de soumission et refuse après deadline (RG35 / RG36)', async () => {
    const { service, txMock } = buildService();
    txMock.project.findFirst.mockResolvedValue({
      id: 'proj-1',
      participationId: 'part-1',
      participation: {
        teamId: 'team-1',
        status: ParticipationStatus.ACCEPTED,
        hackathon: {
          organizationId: 'org-1',
          status: HackathonStatus.IN_PROGRESS,
          submissionDeadline: new Date(Date.now() + 60_000),
          isSuspended: false,
          organization: { status: OrganizationStatus.ACTIVE },
        },
      },
    });
    txMock.submission.findFirst.mockResolvedValue({ version: 2 });
    txMock.submission.create.mockResolvedValue({ id: 'sub-3', version: 3 });

    const created = await service.createSubmission('user-1', GlobalRole.USER, 'proj-1', {
      title: 'FasoAgri v3',
      description: 'Version complète avec documentation API.',
    });
    expect(created.version).toBe(3);

    txMock.project.findFirst.mockResolvedValue({
      id: 'proj-1',
      participationId: 'part-1',
      participation: {
        teamId: 'team-1',
        status: ParticipationStatus.ACCEPTED,
        hackathon: {
          organizationId: 'org-1',
          status: HackathonStatus.IN_PROGRESS,
          submissionDeadline: new Date(Date.now() - 60_000),
          isSuspended: false,
          organization: { status: OrganizationStatus.ACTIVE },
        },
      },
    });

    await expect(
      service.createSubmission('user-1', GlobalRole.USER, 'proj-1', {
        title: 'Late',
        description: 'Tentative après échéance.',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('refuse le téléchargement d’un fichier infecté ou non analysé (RG39)', async () => {
    const { service, txMock } = buildService();
    txMock.submissionFile.findUnique.mockResolvedValue({
      id: 'file-1',
      storageKey: 'projects/1/test.pdf',
      fileName: 'test.pdf',
      scanStatus: FileScanStatus.INFECTED,
    });

    await expect(
      service.getFileDownloadUrl('user-1', GlobalRole.USER, 'file-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('masque les projets publics tant que les résultats ne sont pas publiés (RG38)', async () => {
    const { service, prismaMock } = buildService();
    (prismaMock.hackathon.findFirst as jest.Mock).mockResolvedValue({
      id: 'hack-1',
      resultsPublished: false,
    });

    const list = await service.listPublicHackathonProjects('hack-1');
    expect(list).toEqual([]);
  });

  it('crée un projet PRIVATE par défaut (RG37)', async () => {
    const { service, prismaMock, txMock } = buildService();
    (prismaMock.participation.findUnique as jest.Mock).mockResolvedValue({
      id: 'part-1',
      teamId: 'team-1',
      status: ParticipationStatus.ACCEPTED,
      hackathon: {
        organizationId: 'org-1',
        status: HackathonStatus.IN_PROGRESS,
        isSuspended: false,
        organization: { status: OrganizationStatus.ACTIVE },
      },
    });
    txMock.project.findUnique.mockResolvedValue(null);
    txMock.project.create.mockResolvedValue({ id: 'proj-1', visibility: ProjectVisibility.PRIVATE });

    const proj = await service.upsertProject('user-1', GlobalRole.USER, 'part-1', {
      title: 'Mon projet',
      description: 'Description détaillée du projet.',
    });
    expect(proj.visibility).toBe(ProjectVisibility.PRIVATE);
  });
});
