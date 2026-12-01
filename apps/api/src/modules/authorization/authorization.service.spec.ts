import { ForbiddenException } from '@nestjs/common';
import { GlobalRole } from '@prisma/client';
import type { PrismaService } from '../../database/prisma/prisma.service';
import { AuthorizationService } from './authorization.service';

describe('AuthorizationService (RG33, RG53, RG65, RG66)', () => {
  const mockPrisma = {
    hackathonMember: { count: jest.fn() },
    participationMember: { count: jest.fn() },
  } as unknown as PrismaService;

  const service = new AuthorizationService(mockPrisma);

  it('RG65 : refuse d’attribuer une permission que l’acteur ne détient pas', () => {
    const actorPerms = new Set(['team.update', 'team.invite']);
    expect(() => service.assertNoEscalation(actorPerms, ['team.delete'])).toThrow(ForbiddenException);
    expect(() => service.assertNoEscalation(actorPerms, ['team.invite'])).not.toThrow();
  });

  it('RG53 & RG66 : bloque SUPER_ADMIN sur les projets privés et la gestion d’équipe', () => {
    expect(() => service.assertNotSuperAdminPrivateAccess(GlobalRole.SUPER_ADMIN)).toThrow(ForbiddenException);
    expect(() => service.assertNotSuperAdminTeamAction(GlobalRole.SUPER_ADMIN)).toThrow(ForbiddenException);
    expect(() => service.assertNotSuperAdminPrivateAccess(GlobalRole.USER)).not.toThrow();
  });

  it('RG33 : bloque le cumul staff + participant sur le même hackathon', async () => {
    (mockPrisma.hackathonMember.count as jest.Mock).mockResolvedValue(1);
    (mockPrisma.participationMember.count as jest.Mock).mockResolvedValue(1);

    await expect(service.assertNoHackathonRoleConflict('u1', 'h1')).rejects.toThrow(ForbiddenException);
  });
});
