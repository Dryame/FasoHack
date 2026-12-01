import { INestApplicationContext, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';
import type { EnvConfig } from '../../config/env.validation';

export class RedisIoAdapter extends IoAdapter {
  private readonly adapterLogger = new Logger(RedisIoAdapter.name);
  private adapterConstructor: ReturnType<typeof createAdapter> | null = null;
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private readonly corsOrigin: string;

  constructor(
    app: INestApplicationContext,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {
    super(app);
    this.corsOrigin = configService.get('CORS_ORIGIN', { infer: true });
  }

  async connectToRedis(): Promise<void> {
    const host = this.configService.get('REDIS_HOST', { infer: true });
    const port = this.configService.get('REDIS_PORT', { infer: true });
    const password = this.configService.get('REDIS_PASSWORD', { infer: true });

    try {
      this.pubClient = new Redis({ host, port, password, lazyConnect: true, maxRetriesPerRequest: 2 });
      this.subClient = this.pubClient.duplicate();
      await Promise.all([this.pubClient.connect(), this.subClient.connect()]);
      this.adapterConstructor = createAdapter(this.pubClient, this.subClient);
      this.adapterLogger.log('Adaptateur Socket.IO Redis Pub/Sub connecté.');
    } catch {
      this.adapterLogger.warn('Redis indisponible pour Socket.IO, bascule en adaptateur mémoire local.');
      this.pubClient?.disconnect();
      this.subClient?.disconnect();
      this.pubClient = null;
      this.subClient = null;
      this.adapterConstructor = null;
    }
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, {
      ...options,
      cors: {
        origin: this.corsOrigin,
        credentials: true,
      },
    }) as Server;

    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }
    return server;
  }

  async close(): Promise<void> {
    await Promise.all([
      this.pubClient?.quit().catch(() => undefined),
      this.subClient?.quit().catch(() => undefined),
    ]);
  }
}
