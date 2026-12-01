import { Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { CONTEXTUAL_ROLES_SEED, PERMISSIONS_SEED, type RoleSeed } from './rbac.data';

const prisma = new PrismaClient();
const logger = new Logger('DatabaseSeed');

async function seedPermissions(): Promise<Map<string, string>> {
  const permissionIds = new Map<string, string>();
  for (const item of PERMISSIONS_SEED) {
    const record = await prisma.permission.upsert({
      where: { code: item.code },
      update: { scope: item.scope, description: item.description },
      create: { code: item.code, scope: item.scope, description: item.description },
    });
    permissionIds.set(record.code, record.id);
  }
  return permissionIds;
}

async function seedRole(role: RoleSeed, permissionIds: Map<string, string>): Promise<void> {
  const roleRecord = await prisma.contextualRole.upsert({
    where: { code: role.code },
    update: { label: role.label, scope: role.scope, isSystem: true },
    create: { code: role.code, label: role.label, scope: role.scope, isSystem: true },
  });

  await prisma.rolePermission.deleteMany({ where: { roleId: roleRecord.id } });

  const mappings = role.permissionCodes
    .map((code) => permissionIds.get(code))
    .filter((id): id is string => id !== undefined)
    .map((permissionId) => ({ roleId: roleRecord.id, permissionId }));

  if (mappings.length > 0) {
    await prisma.rolePermission.createMany({ data: mappings });
  }
}

async function main(): Promise<void> {
  const permissionIds = await seedPermissions();
  for (const role of CONTEXTUAL_ROLES_SEED) {
    await seedRole(role, permissionIds);
  }
  logger.log(`Seed RBAC terminé : ${permissionIds.size} permissions et ${CONTEXTUAL_ROLES_SEED.length} rôles.`);
}

void main()
  .catch((error: unknown) => {
    logger.error('Échec du seed RBAC', error instanceof Error ? error.stack : String(error));
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
