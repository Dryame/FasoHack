import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import {
  GlobalRole,
  HackathonStatus,
  OrganizationStatus,
  ParticipationStatus,
  ProfileType,
} from '@prisma/client';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { AuthorizationService } from '../authorization/authorization.service';
import { ParticipationsService } from './participations.service';

describe('ParticipationsService (RG27, RG28, RG32, RG33, RG58, RG59, RG69, RG70, RG84)', () => {
  const buildService = () => {
    const txMock = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      hackathon: { findFirst: jest.fn() },
      team: { findFirst: jest.fn(), create: jest.fn() },
      participation: {
        count: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      participationMember: {
        findFirst: jest.fn(),
        deleteMany: jest.fn(),
        createMany: jest.fn(),
        updateMany: jest.fn(),
      },
      hackathonMember: { findFirst: jest.fn() },
    };

    const prismaMock = {
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      hackathon: txMock.hackathon,
      team: txMock.team,
      participation: txMock.participation,
      participationMember: txMock.participationMember,
      hackathonMember: txMock.hackathonMember,
    } as unknown as PrismaService;

    const authzMock = {
      assertNotSuperAdminTeamAction: jest.fn((role: GlobalRole) => {
        if (role === GlobalRole.SUPER_ADMIN) {
          throw new ForbiddenException('RG66');
        }
      }),
      getTeamPermissions: jest.fn().mockResolvedValue(new Set(['team.register'])),
      getHackathonPermissions: jest.fn().mockResolvedValue(new Set(['hackathon.participants.manage'])),
      getOrganizationPermissions: jest.fn().mockResolvedValue(new Set<string>()),
    } as unknown as AuthorizationService;

    const auditMock = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;

    return {
      service: new ParticipationsService(prismaMock, authzMock, auditMock),
      txMock,
    };
  };

  it('place en liste d’attente quand maxTeams est atteint (RG58 / RG69)', async () => {
    const { service, txMock } = buildService();
    txMock.hackathon.findFirst.mockResolvedValue({
      id: 'hack-1',
      organizationId: 'org-1',
      status: HackathonStatus.REGISTRATION_OPEN,
      isSuspended: false,
      allowedProfiles: [ProfileType.STUDENT],
      teamSizeMin: 1,
      teamSizeMax: 4,
      maxTeams: 2,
      organization: { status: OrganizationStatus.ACTIVE },
    });
    txMock.team.findFirst.mockResolvedValue({
      id: 'team-1',
      isSuspended: false,
      members: [{ userId: 'user-1', user: { profile: { profileType: ProfileType.STUDENT } } }],
    });
    txMock.participation.findUnique.mockResolvedValue(null);
    txMock.participationMember.findFirst.mockResolvedValue(null);
    txMock.hackathonMember.findFirst.mockResolvedValue(null);
    txMock.participation.count.mockResolvedValue(2);
    txMock.participation.create.mockResolvedValue({
      id: 'part-1',
      status: ParticipationStatus.WAITLISTED,
    });

    const result = await service.registerTeam('user-1', GlobalRole.USER, 'hack-1', 'team-1');
    expect(result.status).toBe(ParticipationStatus.WAITLISTED);
    expect(txMock.$queryRaw).toHaveBeenCalled();
  });

  it('refuse l’inscription si aucun membre n’a un profil admis (RG27) ou taille < min (RG70)', async () => {
    const { service, txMock } = buildService();
    txMock.hackathon.findFirst.mockResolvedValue({
      id: 'hack-1',
      organizationId: 'org-1',
      status: HackathonStatus.REGISTRATION_OPEN,
      isSuspended: false,
      allowedProfiles: [ProfileType.STARTUP],
      teamSizeMin: 2,
      teamSizeMax: 4,
      maxTeams: 10,
      organization: { status: OrganizationStatus.ACTIVE },
    });
    txMock.team.findFirst.mockResolvedValue({
      id: 'team-1',
      isSuspended: false,
      members: [{ userId: 'user-1', user: { profile: { profileType: ProfileType.STUDENT } } }],
    });
    txMock.participation.findUnique.mockResolvedValue(null);
    txMock.participationMember.findFirst.mockResolvedValue(null);
    txMock.hackathonMember.findFirst.mockResolvedValue(null);

    await expect(
      service.registerTeam('user-1', GlobalRole.USER, 'hack-1', 'team-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('refuse de sortir une équipe de la liste d’attente si aucune place n’est libre (RG59 / RG69)', async () => {
    const { service, txMock } = buildService();
    txMock.hackathon.findFirst.mockResolvedValue({
      id: 'hack-1',
      organizationId: 'org-1',
      isSuspended: false,
      maxTeams: 5,
      organization: { status: OrganizationStatus.ACTIVE },
    });
    txMock.participation.findFirst.mockResolvedValue({
      id: 'part-1',
      hackathonId: 'hack-1',
      status: ParticipationStatus.WAITLISTED,
    });
    txMock.participation.count.mockResolvedValue(5);

    await expect(
      service.decideParticipation('org-1', 'hack-1', 'part-1', { accept: true }),
    ).rejects.toThrow(ConflictException);
  });

  it('exige un motif lors du rejet ou du refus de profil (RG59 / RG84)', async () => {
    const { service, txMock } = buildService();
    txMock.hackathon.findFirst.mockResolvedValue({
      id: 'hack-1',
      organizationId: 'org-1',
      isSuspended: false,
      organization: { status: OrganizationStatus.ACTIVE },
    });

    await expect(
      service.validateProfile('org-1', 'hack-1', 'part-1', { approved: false }),
    ).rejects.toThrow(BadRequestException);
  });
});
