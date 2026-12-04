import { Injectable, NestMiddleware, Optional } from '@nestjs/common';
import * as crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { PlatformTelemetryService } from '../telemetry/platform-telemetry.service';

export interface RequestWithCorrelation extends Request {
  correlationId?: string;
}

const SAFE_CORRELATION_RE = /^[a-zA-Z0-9._-]{8,64}$/;

@Injectable()
export class CorrelationMiddleware implements NestMiddleware {
  constructor(@Optional() private readonly telemetry?: PlatformTelemetryService) {}

  use(req: RequestWithCorrelation, res: Response, next: NextFunction): void {
    const incoming = req.headers['x-correlation-id'];
    const raw = typeof incoming === 'string' ? incoming.trim() : '';
    const correlationId = SAFE_CORRELATION_RE.test(raw) ? raw : crypto.randomUUID();
    req.correlationId = correlationId;
    res.setHeader('X-Correlation-Id', correlationId);

    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      this.telemetry?.recordHttp(req.originalUrl || req.url, res.statusCode, elapsedMs);
    });

    next();
  }
}
