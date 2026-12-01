import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { GlobalRole } from '@prisma/client';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { TeamsService } from './teams.service';

describe('TeamsService (RG66 & RG73)', () => {
  const mockParticipationCount = jest.fn();
  const prismaMock = {
    participation: { count: mockParticipationCount },
  } as unknown as PrismaService;

  const authzService = new AuthorizationService(prismaMock);
  jest.spyOn(authzService, 'getTeamPermissions').mockResolvedValue(new Set(['team.delete']));

  const teamsService = new TeamsService(prismaMock, authzService, {} as AuditService);

  it('RG66 : interdit à SUPER_ADMIN de créer une équipe', async () => {
    await expect(
      teamsService.create('super-1', GlobalRole.SUPER_ADMIN, { name: 'Team SA' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('RG73 : refuse la suppression d’une équipe avec participation active', async () => {
    mockParticipationCount.mockResolvedValue(1);

    await expect(teamsService.softDelete('owner-1', 'team-1')).rejects.toThrow(BadRequestException);
  });
});
