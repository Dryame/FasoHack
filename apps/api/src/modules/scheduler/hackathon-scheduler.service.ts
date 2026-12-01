import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HackathonStatus, InvitationStatus } from '@prisma/client';
import Redis from 'ioredis';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ProjectsService } from '../projects/projects.service';

const LOCK_KEY = 'fasohack:scheduler:phase-tick';
const LOCK_TTL_MS = 50_000;

@Injectable()
export class HackathonSchedulerService implements OnModuleDestroy {
  private readonly logger = new Logger(HackathonSchedulerService.name);
  private readonly redis: Redis | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly projectsService: ProjectsService,
    private readonly audit: AuditService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    const isTest = configService.get('NODE_ENV', { infer: true }) === 'test';
    this.redis = isTest
      ? null
      : new Redis({
          host: configService.get('REDIS_HOST', { infer: true }),
          port: configService.get('REDIS_PORT', { infer: true }),
          password: configService.get('REDIS_PASSWORD', { infer: true }),
          lazyConnect: true,
          maxRetriesPerRequest: 1,
        });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }

  // TRA-06 : Tâche planifiée idempotente des transitions automatiques de phase et expirations
  @Cron(CronExpression.EVERY_MINUTE)
  async runTick(): Promise<void> {
    if (this.redis) {
      const acquired = await this.redis
        .set(LOCK_KEY, '1', 'PX', LOCK_TTL_MS, 'NX')
        .catch(() => 'OK');
      if (acquired !== 'OK') {
        return;
      }
    }

    const now = new Date();
    await this.advanceHackathonPhases(now);
    await this.expireInvitations(now);
  }

  async advanceHackathonPhases(now: Date): Promise<void> {
    const candidates = await this.prisma.hackathon.findMany({
      where: {
        deletedAt: null,
        isSuspended: false,
        organization: { status: 'ACTIVE' },
        status: {
          in: [
            HackathonStatus.PUBLISHED,
            HackathonStatus.REGISTRATION_OPEN,
            HackathonStatus.IN_PROGRESS,
          ],
        },
      },
    });

    for (const h of candidates) {
      if (
        h.status === HackathonStatus.PUBLISHED &&
        h.registrationOpensAt &&
        h.registrationOpensAt <= now
      ) {
        await this.transitionPhaseIdempotent(h.id, h.organizationId, HackathonStatus.PUBLISHED, HackathonStatus.REGISTRATION_OPEN);
      } else if (
        h.status === HackathonStatus.REGISTRATION_OPEN &&
        h.startsAt &&
        h.startsAt <= now
      ) {
        await this.transitionPhaseIdempotent(h.id, h.organizationId, HackathonStatus.REGISTRATION_OPEN, HackathonStatus.IN_PROGRESS);
      } else if (
        h.status === HackathonStatus.IN_PROGRESS &&
        h.submissionDeadline &&
        h.submissionDeadline <= now
      ) {
        await this.lockAndMoveToEvaluation(h.id, h.organizationId);
      }
    }
  }

  private async transitionPhaseIdempotent(
    hackathonId: string,
    organizationId: string,
    expectedStatus: HackathonStatus,
    nextStatus: HackathonStatus,
  ): Promise<void> {
    const result = await this.prisma.hackathon.updateMany({
      where: { id: hackathonId, status: expectedStatus, isSuspended: false },
      data: { status: nextStatus },
    });
    if (result.count > 0) {
      await this.audit.record({
        action: 'HACKATHON_PHASE_AUTO_TRANSITION',
        targetType: 'Hackathon',
        targetId: hackathonId,
        organizationId,
        metadata: { from: expectedStatus, to: nextStatus },
      });
    }
  }

  // RG83 : Passage en EVALUATION et verrouillage atomique des soumissions à l'échéance
  private async lockAndMoveToEvaluation(
    hackathonId: string,
    organizationId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.hackathon.updateMany({
        where: { id: hackathonId, status: HackathonStatus.IN_PROGRESS, isSuspended: false },
        data: { status: HackathonStatus.EVALUATION },
      });
      if (updated.count === 0) {
        return;
      }
      await this.projectsService.lockSubmissionsAtDeadline(hackathonId, tx);
      await this.audit.record(
        {
          action: 'HACKATHON_SUBMISSIONS_LOCKED_AT_DEADLINE',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId,
        },
        tx,
      );
      this.logger.log(`Hackathon ${hackathonId} basculé en EVALUATION et soumissions verrouillées.`);
    });
  }

  async expireInvitations(now: Date): Promise<void> {
    await this.prisma.invitation.updateMany({
      where: {
        status: InvitationStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      data: { status: InvitationStatus.EXPIRED },
    });
  }
}
