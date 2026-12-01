import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import {
  GlobalRole,
  HackathonMemberRole,
  HackathonStatus,
  JuryAssignmentMode,
  OrganizationStatus,
} from '@prisma/client';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { AuthorizationService } from '../authorization/authorization.service';
import { EvaluationService } from './evaluation.service';

describe('EvaluationService (RG40, RG41, RG42, RG45, RG52)', () => {
  const buildService = () => {
    const txMock = {
      submission: { findUnique: jest.fn() },
      participationMember: { findFirst: jest.fn() },
      juryAssignment: { findUnique: jest.fn() },
      evaluation: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      hackathon: { update: jest.fn() },
    };

    const prismaMock = {
      runWithRlsContext: jest.fn(async (_ctx: unknown, cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      hackathon: { findFirst: jest.fn(), update: jest.fn() },
      hackathonMember: { findUnique: jest.fn() },
      evaluationCriterion: { findFirst: jest.fn() },
      laureate: { findMany: jest.fn() },
    } as unknown as PrismaService;

    const authzMock = {
      getHackathonPermissions: jest
        .fn()
        .mockResolvedValue(new Set(['hackathon.criteria.manage', 'results.publish', 'results.publish_details'])),
      getOrganizationPermissions: jest.fn().mockResolvedValue(new Set<string>()),
    } as unknown as AuthorizationService;

    const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;

    return {
      service: new EvaluationService(prismaMock, authzMock, auditMock),
      prismaMock,
      txMock,
    };
  };

  it('interdit de modifier les critères une fois l’évaluation commencée (RG40)', async () => {
    const { service, prismaMock } = buildService();
    (prismaMock.hackathon.findFirst as jest.Mock).mockResolvedValue({
      id: 'hack-1',
      organizationId: 'org-1',
      status: HackathonStatus.EVALUATION,
      isSuspended: false,
      organization: { status: OrganizationStatus.ACTIVE },
    });

    await expect(
      service.upsertConfig('org-1', 'hack-1', {
        juryQuorum: 2,
        juryAssignmentMode: JuryAssignmentMode.ALL,
        criteria: [
          {
            weightPercent: 100,
            tieBreakerOrder: 1,
            translations: [{ language: 'FR', label: 'Impact' }],
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('refuse une seconde note validée du même juré et interdit le conflit d’intérêts (RG41 / RG42)', async () => {
    const { service, prismaMock, txMock } = buildService();
    (prismaMock.hackathon.findFirst as jest.Mock).mockResolvedValue({
      id: 'hack-1',
      organizationId: 'org-1',
      status: HackathonStatus.EVALUATION,
      juryAssignmentMode: JuryAssignmentMode.ALL,
      isSuspended: false,
      organization: { status: OrganizationStatus.ACTIVE },
    });
    (prismaMock.hackathonMember.findUnique as jest.Mock).mockResolvedValue({
      id: 'hm-1',
      userId: 'jury-user',
      role: HackathonMemberRole.JURY,
    });
    (prismaMock.evaluationCriterion.findFirst as jest.Mock).mockResolvedValue({ id: 'crit-1' });
    txMock.submission.findUnique.mockResolvedValue({
      id: 'sub-1',
      project: { participation: { id: 'part-1', hackathonId: 'hack-1' } },
    });

    txMock.participationMember.findFirst.mockResolvedValue({ id: 'pm-1' });
    await expect(
      service.submitScore('jury-user', GlobalRole.USER, 'hack-1', 'sub-1', {
        criterionId: 'crit-1',
        score: 8,
        finalize: true,
      }),
    ).rejects.toThrow(ForbiddenException);

    txMock.participationMember.findFirst.mockResolvedValue(null);
    txMock.evaluation.findUnique.mockResolvedValue({ id: 'eval-1', isFinalized: true });
    await expect(
      service.submitScore('jury-user', GlobalRole.USER, 'hack-1', 'sub-1', {
        criterionId: 'crit-1',
        score: 9,
        finalize: true,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('refuse de publier les notes détaillées (b) avant les résultats (a) (RG52)', async () => {
    const { service, prismaMock } = buildService();
    (prismaMock.hackathon.findFirst as jest.Mock).mockResolvedValue({
      id: 'hack-1',
      organizationId: 'org-1',
      status: HackathonStatus.CLOSED,
      resultsPublished: false,
      isSuspended: false,
      organization: { status: OrganizationStatus.ACTIVE },
    });

    await expect(
      service.publishDetailedScores('org-1', 'hack-1', { confirmPublication: true }),
    ).rejects.toThrow(BadRequestException);
  });
});
