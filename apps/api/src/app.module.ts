import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor';
import { CorrelationMiddleware } from './common/middleware/correlation.middleware';
import { TelemetryModule } from './common/telemetry/telemetry.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { validateEnv } from './config/env.validation';
import { PrismaModule } from './database/prisma/prisma.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { AuthorizationModule } from './modules/authorization/authorization.module';
import { EvaluationModule } from './modules/evaluation/evaluation.module';
import { HackathonsModule } from './modules/hackathons/hackathons.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { ParticipationsModule } from './modules/participations/participations.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { SchedulerModule } from './modules/scheduler/scheduler.module';
import { SupportModule } from './modules/support/support.module';
import { TeamsModule } from './modules/teams/teams.module';
import { CryptoModule } from './shared/crypto/crypto.module';
import { MailerModule } from './shared/mail/mailer.module';
import { SecurityModule } from './shared/security/security.module';
import { StorageModule } from './shared/storage/storage.module';

const GLOBAL_THROTTLE_TTL_MS = 60_000;
const GLOBAL_THROTTLE_LIMIT = 60;

function resolveGlobalThrottleLimit(): number {
  if (process.env.NODE_ENV === 'test') {
    const parsed = Number(process.env.E2E_THROTTLE_LIMIT);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return GLOBAL_THROTTLE_LIMIT;
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: GLOBAL_THROTTLE_TTL_MS,
        limit: resolveGlobalThrottleLimit(),
      },
    ]),
    TelemetryModule,
    PrismaModule,
    CryptoModule,
    MailerModule,
    StorageModule,
    SecurityModule,
    AuditModule,
    AuthorizationModule,
    NotificationsModule,
    RealtimeModule,
    AuthModule,
    OrganizationsModule,
    HackathonsModule,
    TeamsModule,
    ParticipationsModule,
    ProjectsModule,
    EvaluationModule,
    SupportModule,
    AdminModule,
    SchedulerModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalHttpExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationMiddleware).forRoutes('*');
  }
}
