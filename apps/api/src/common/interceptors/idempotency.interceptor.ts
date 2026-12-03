import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import Redis from 'ioredis';
import { Observable, catchError, from, of, switchMap, tap, throwError } from 'rxjs';
import type { EnvConfig } from '../../config/env.validation';
import type { RequestWithUser } from '../guards/jwt-auth.guard';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH']);
const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;
const IN_FLIGHT_TTL_SECONDS = 60;

interface CachedResponsePayload {
  status: 'IN_FLIGHT' | 'DONE';
  body?: unknown;
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor, OnModuleDestroy {
  private readonly redis: Redis | null;

  constructor(configService: ConfigService<EnvConfig, true>) {
    const host = configService.get('REDIS_HOST', { infer: true });
    const port = configService.get('REDIS_PORT', { infer: true });
    const password = configService.get('REDIS_PASSWORD', { infer: true });
    this.redis = host
      ? new Redis({
          host,
          port,
          password: password || undefined,
          lazyConnect: true,
          maxRetriesPerRequest: 1,
        })
      : null;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis && this.redis.status !== 'end') {
      await this.redis.quit().catch(() => null);
    }
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    if (!req || !MUTATING_METHODS.has(req.method) || !this.redis) {
      return next.handle();
    }

    const rawKey = req.headers['idempotency-key'];
    const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!idempotencyKey || idempotencyKey.length > 128) {
      return next.handle();
    }

    const actorScope = req.user?.sub ?? req.ip ?? 'anon';
    const digest = crypto
      .createHash('sha256')
      .update(`${actorScope}:${req.method}:${req.originalUrl}:${idempotencyKey}`)
      .digest('hex');
    const cacheKey = `idempotency:${digest}`;

    return from(this.acquireOrFetch(cacheKey)).pipe(
      switchMap((cached) => {
        if (cached) {
          return of(cached.body);
        }
        return next.handle().pipe(
          tap((responseBody) => {
            const payload: CachedResponsePayload = { status: 'DONE', body: responseBody };
            void this.redis
              ?.set(cacheKey, JSON.stringify(payload), 'EX', IDEMPOTENCY_TTL_SECONDS)
              .catch(() => null);
          }),
          catchError((err: unknown) => {
            void this.redis?.del(cacheKey).catch(() => null);
            return throwError(() => err);
          }),
        );
      }),
    );
  }

  private async acquireOrFetch(cacheKey: string): Promise<CachedResponsePayload | null> {
    if (!this.redis) return null;
    try {
      const existing = await this.redis.get(cacheKey);
      if (existing) {
        const parsed = JSON.parse(existing) as CachedResponsePayload;
        if (parsed.status === 'IN_FLIGHT') {
          throw new ConflictException('Requête identique déjà en cours de traitement.');
        }
        return parsed;
      }

      const lockValue: CachedResponsePayload = { status: 'IN_FLIGHT' };
      const acquired = await this.redis.set(
        cacheKey,
        JSON.stringify(lockValue),
        'EX',
        IN_FLIGHT_TTL_SECONDS,
        'NX',
      );
      if (acquired !== 'OK') {
        throw new ConflictException('Requête identique déjà en cours de traitement.');
      }
      return null;
    } catch (err) {
      if (err instanceof ConflictException) {
        throw err;
      }
      return null;
    }
  }
}
