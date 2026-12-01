import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GlobalRole, Prisma, PrismaClient } from '@prisma/client';
import type { EnvConfig } from '../../config/env.validation';

export interface RlsContext {
  userId: string | null;
  globalRole: GlobalRole | 'ANONYMOUS';
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(configService: ConfigService<EnvConfig, true>) {
    // Sécurité : le runtime se connecte via le rôle non-superuser (RLS active)
    super({
      datasources: {
        db: {
          url: configService.get('DATABASE_APP_URL', { infer: true }),
        },
      },
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  // Définit le contexte RLS localement à la transaction pour éviter toute fuite sur le pool
  async runWithRlsContext<T>(
    context: RlsContext,
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRaw`
        SELECT
          set_config('app.current_user_id', ${context.userId ?? ''}, true),
          set_config('app.current_global_role', ${context.globalRole}, true)
      `;
      return operation(tx);
    });
  }
}
