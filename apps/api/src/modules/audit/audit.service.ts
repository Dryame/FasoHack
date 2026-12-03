import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../database/prisma/prisma.service';

export interface AuditEntryInput {
  actorId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  organizationId?: string | null;
  reason?: string;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntryInput, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    const executeRaw = (client as Partial<Pick<PrismaService, '$executeRaw'>>).$executeRaw;

    // Insertion SQL sans RETURNING afin de préserver audit_logs_select_policy (RG48 / ORG-07)
    if (typeof executeRaw === 'function') {
      const id = crypto.randomUUID();
      const metadataJson =
        entry.metadata !== undefined &&
        entry.metadata !== null &&
        entry.metadata !== (Prisma.JsonNull as unknown) &&
        entry.metadata !== (Prisma.DbNull as unknown)
          ? JSON.stringify(entry.metadata)
          : null;

      await client.$executeRaw`
        INSERT INTO "audit_logs" (
          "id",
          "actor_id",
          "action",
          "target_type",
          "target_id",
          "organization_id",
          "reason",
          "metadata",
          "ip_address"
        ) VALUES (
          ${id}::uuid,
          ${entry.actorId ?? null}::uuid,
          ${entry.action},
          ${entry.targetType ?? null},
          ${entry.targetId ?? null},
          ${entry.organizationId ?? null}::uuid,
          ${entry.reason ?? null},
          ${metadataJson}::jsonb,
          ${entry.ipAddress ?? null}
        )
      `;
      return;
    }

    await client.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        organizationId: entry.organizationId ?? null,
        reason: entry.reason ?? null,
        metadata: entry.metadata ?? Prisma.JsonNull,
        ipAddress: entry.ipAddress ?? null,
      },
    });
  }
}
