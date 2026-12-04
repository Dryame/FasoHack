import { ConfigService } from '@nestjs/config';
import { HackathonStatus } from '@prisma/client';
import type { EnvConfig } from '../../config/env.validation';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { ProjectsService } from '../projects/projects.service';
import { HackathonSchedulerService } from './hackathon-scheduler.service';

describe('HackathonSchedulerService (TRA-06 / RG83)', () => {
  it('bascule IN_PROGRESS en EVALUATION et verrouille les soumissions de façon idempotente', async () => {
    const txMock = {
      hackathon: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const prismaMock = {
      hackathon: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'h-1',
            organizationId: 'org-1',
            status: HackathonStatus.IN_PROGRESS,
            submissionDeadline: new Date(Date.now() - 10_000),
            registrationOpensAt: null,
            startsAt: null,
          },
        ]),
        updateMany: jest.fn(),
      },
      invitation: { updateMany: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    } as unknown as PrismaService;

    const projectsMock = {
      lockSubmissionsAtDeadline: jest.fn().mockResolvedValue(undefined),
    } as unknown as ProjectsService;
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const configMock = {
      get: jest.fn((key: keyof EnvConfig) => (key === 'NODE_ENV' ? 'test' : undefined)),
    } as unknown as ConfigService<EnvConfig, true>;

    const scheduler = new HackathonSchedulerService(prismaMock, projectsMock, auditMock, configMock);
    await scheduler.runTick();

    expect(txMock.hackathon.updateMany).toHaveBeenCalledWith({
      where: { id: 'h-1', status: HackathonStatus.IN_PROGRESS, isSuspended: false },
      data: { status: HackathonStatus.EVALUATION },
    });
    expect(projectsMock.lockSubmissionsAtDeadline).toHaveBeenCalledWith('h-1', txMock);
  });

  it('envoie un rappel NOT-07 H-24 sans doublon lors de ticks répétés', async () => {
    const prismaMock = {
      hackathon: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'h-2',
            slug: 'agri-hack',
            organizationId: 'org-1',
            status: HackathonStatus.IN_PROGRESS,
            submissionDeadline: new Date(Date.now() + 6 * 60 * 60 * 1000),
          },
        ]),
      },
      auditLog: {
        findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'log-1' }),
      },
      participationMember: {
        findMany: jest.fn().mockResolvedValue([{ userId: 'u-1' }]),
      },
    } as unknown as PrismaService;

    const projectsMock = {} as unknown as ProjectsService;
    const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const configMock = {
      get: jest.fn((key: keyof EnvConfig) => (key === 'NODE_ENV' ? 'test' : undefined)),
    } as unknown as ConfigService<EnvConfig, true>;
    const notificationsMock = {
      enqueueNotification: jest.fn().mockResolvedValue(undefined),
    } as unknown as NotificationsService;

    const scheduler = new HackathonSchedulerService(
      prismaMock,
      projectsMock,
      auditMock,
      configMock,
      notificationsMock,
    );

    const now = new Date();
    await scheduler.dispatchDeadlineReminders(now);
    await scheduler.dispatchDeadlineReminders(now);

    expect(notificationsMock.enqueueNotification).toHaveBeenCalledTimes(1);
    expect(auditMock.record).toHaveBeenCalledTimes(1);
  });
});
