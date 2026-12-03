import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';
import type { Response } from 'express';
import type { RequestWithCorrelation } from '../middleware/correlation.middleware';

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithCorrelation>();
    const correlationId = request.correlationId ?? crypto.randomUUID();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message = this.extractMessage(body);
      response.status(status).json({ statusCode: status, message, correlationId });
      return;
    }

    const detail = exception instanceof Error ? exception.stack : String(exception);
    this.logger.error(`[${correlationId}] ${request.method} ${request.url}`, detail);

    // Sécurité : aucune fuite de stack trace ou d'erreur interne SQL vers le client
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Une erreur interne est survenue.',
      correlationId,
    });
  }

  private extractMessage(body: string | object): string | string[] {
    if (typeof body === 'string') {
      return body;
    }
    if ('message' in body) {
      const msg = (body as { message: unknown }).message;
      if (typeof msg === 'string' || Array.isArray(msg)) {
        return msg as string | string[];
      }
    }
    return 'Requête invalide.';
  }
}
