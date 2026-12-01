import { CONTEXTUAL_ROLES_SEED, PERMISSIONS_SEED } from './rbac.data';

describe('RBAC Seed Integrity (Annexe B & RG65)', () => {
  it('déclare exactement les 31 permissions uniques', () => {
    const codes = new Set(PERMISSIONS_SEED.map((p) => p.code));
    expect(PERMISSIONS_SEED).toHaveLength(31);
    expect(codes.size).toBe(31);
  });

  it('ne référence que des permissions existantes dans les rôles par défaut', () => {
    const validCodes = new Set(PERMISSIONS_SEED.map((p) => p.code));
    for (const role of CONTEXTUAL_ROLES_SEED) {
      for (const permCode of role.permissionCodes) {
        expect(validCodes.has(permCode)).toBe(true);
      }
    }
  });

  it("interdit team.delete, team.transfer_owner et team.permissions.manage à TEAM_ADMIN", () => {
    const teamAdmin = CONTEXTUAL_ROLES_SEED.find((r) => r.code === 'TEAM_ADMIN');
    expect(teamAdmin).toBeDefined();
    expect(teamAdmin?.permissionCodes).not.toContain('team.delete');
    expect(teamAdmin?.permissionCodes).not.toContain('team.transfer_owner');
    expect(teamAdmin?.permissionCodes).not.toContain('team.permissions.manage');
  });
});
