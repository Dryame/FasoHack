import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as net from 'net';
import type { EnvConfig } from '../../config/env.validation';

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
}

const SMTP_TIMEOUT_MS = 5000;

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly host: string;
  private readonly port: number;
  private readonly from: string;
  private readonly nodeEnv: string;

  constructor(configService: ConfigService<EnvConfig, true>) {
    this.host = configService.get('SMTP_HOST', { infer: true });
    this.port = configService.get('SMTP_PORT', { infer: true });
    this.from = configService.get('SMTP_FROM', { infer: true });
    this.nodeEnv = configService.get('NODE_ENV', { infer: true });
  }

  async sendMail(input: SendMailInput): Promise<void> {
    if (this.nodeEnv === 'test') {
      return;
    }
    try {
      await this.dispatchRawSmtp(input);
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : 'Erreur SMTP inconnue';
      this.logger.warn(`Envoi e-mail différé ou indisponible vers ${this.host}:${this.port} (${reason})`);
    }
  }

  private dispatchRawSmtp(input: SendMailInput): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      socket.setTimeout(SMTP_TIMEOUT_MS);

      const commands = [
        'EHLO fasohack.local',
        `MAIL FROM:<${this.from}>`,
        `RCPT TO:<${input.to}>`,
        'DATA',
        `From: FasoHack <${this.from}>\r\nTo: <${input.to}>\r\nSubject: ${input.subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${input.text}\r\n.`,
        'QUIT',
      ];
      let step = 0;

      socket.on('data', () => {
        if (step < commands.length) {
          socket.write(`${commands[step]}\r\n`);
          step += 1;
          return;
        }
        socket.end();
        resolve();
      });
      socket.on('timeout', () => {
        socket.destroy();
        reject(new Error('Délai SMTP dépassé'));
      });
      socket.on('error', reject);
    });
  }
}
