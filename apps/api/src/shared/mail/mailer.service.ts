import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as net from 'net';
import * as tls from 'tls';
import type { EnvConfig } from '../../config/env.validation';

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
}

type SmtpSocket = net.Socket | tls.TLSSocket;

const SMTP_TIMEOUT_MS = 10_000;

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly host: string;
  private readonly port: number;
  private readonly secure: boolean;
  private readonly user: string;
  private readonly pass: string;
  private readonly fromHeader: string;
  private readonly envelopeFrom: string;
  private readonly nodeEnv: string;
  private readonly testOutbox: SendMailInput[] = [];

  constructor(configService: ConfigService<EnvConfig, true>) {
    this.host = configService.get('SMTP_HOST', { infer: true });
    this.port = configService.get('SMTP_PORT', { infer: true });
    this.secure = configService.get('SMTP_SECURE', { infer: true });
    this.user = configService.get('SMTP_USER', { infer: true });
    this.pass = configService.get('SMTP_PASS', { infer: true });
    const rawFrom = configService.get('SMTP_FROM', { infer: true });
    this.envelopeFrom = this.extractAddress(rawFrom, this.user);
    this.fromHeader = rawFrom.includes('<') ? rawFrom : `FasoHack <${this.envelopeFrom}>`;
    this.nodeEnv = configService.get('NODE_ENV', { infer: true });
  }

  async sendMail(input: SendMailInput): Promise<void> {
    if (this.nodeEnv === 'test') {
      this.testOutbox.push({ ...input });
      return;
    }
    try {
      await this.dispatchSmtp(input);
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : 'Erreur SMTP inconnue';
      this.logger.warn(`Échec d'envoi Gmail/SMTP vers ${this.host}:${this.port} (${reason})`);
    }
  }

  getTestOutbox(): readonly SendMailInput[] {
    return this.testOutbox;
  }

  clearTestOutbox(): void {
    this.testOutbox.length = 0;
  }

  private extractAddress(rawFrom: string, fallbackUser: string): string {
    const start = rawFrom.indexOf('<');
    const end = rawFrom.indexOf('>', start + 1);
    if (start >= 0 && end > start + 1) {
      return rawFrom.slice(start + 1, end).trim();
    }
    if (rawFrom.includes('@')) {
      return rawFrom.trim();
    }
    return fallbackUser.length > 0 ? fallbackUser : 'no-reply@fasohack.bf';
  }

  private async dispatchSmtp(input: SendMailInput): Promise<void> {
    let socket = await this.openSocket();
    try {
      await this.readResponse(socket, 220);
      await this.sendCommand(socket, 'EHLO fasohack.bf', 250);

      if (!this.secure && this.user.length > 0 && this.pass.length > 0) {
        await this.sendCommand(socket, 'STARTTLS', 220);
        socket = await this.upgradeToTls(socket);
        await this.sendCommand(socket, 'EHLO fasohack.bf', 250);
      }

      if (this.user.length > 0 && this.pass.length > 0) {
        const plainAuth = Buffer.from(`\u0000${this.user}\u0000${this.pass}`, 'utf8').toString('base64');
        await this.sendCommand(socket, `AUTH PLAIN ${plainAuth}`, 235);
      }

      await this.sendCommand(socket, `MAIL FROM:<${this.envelopeFrom}>`, 250);
      await this.sendCommand(socket, `RCPT TO:<${input.to}>`, 250);
      await this.sendCommand(socket, 'DATA', 354);

      const encodedSubject = `=?UTF-8?B?${Buffer.from(input.subject, 'utf8').toString('base64')}?=`;
      const normalizedBody = input.text
        .replace(/\r?\n/g, '\r\n')
        .split('\r\n')
        .map((line) => (line.startsWith('.') ? `.${line}` : line))
        .join('\r\n');

      const mimePayload = [
        `From: ${this.fromHeader}`,
        `To: <${input.to}>`,
        `Subject: ${encodedSubject}`,
        `Date: ${new Date().toUTCString()}`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=utf-8',
        'Content-Transfer-Encoding: 8bit',
        '',
        normalizedBody,
        '.',
      ].join('\r\n');

      await this.sendCommand(socket, mimePayload, 250);
      await this.sendCommand(socket, 'QUIT', 221).catch(() => undefined);
    } finally {
      socket.destroy();
    }
  }

  private openSocket(): Promise<SmtpSocket> {
    return new Promise((resolve, reject) => {
      const socket: SmtpSocket = this.secure
        ? tls.connect({ host: this.host, port: this.port, servername: this.host })
        : net.createConnection({ host: this.host, port: this.port });

      socket.setTimeout(SMTP_TIMEOUT_MS);
      const onError = (err: Error) => {
        socket.destroy();
        reject(err);
      };
      socket.once('error', onError);
      socket.once('timeout', () => {
        socket.destroy();
        reject(new Error('Délai de connexion SMTP dépassé'));
      });
      socket.once(this.secure ? 'secureConnect' : 'connect', () => {
        socket.removeListener('error', onError);
        resolve(socket);
      });
    });
  }

  private upgradeToTls(plainSocket: SmtpSocket): Promise<tls.TLSSocket> {
    return new Promise((resolve, reject) => {
      const tlsSocket = tls.connect({
        socket: plainSocket,
        servername: this.host,
      });
      tlsSocket.setTimeout(SMTP_TIMEOUT_MS);
      tlsSocket.once('error', (err) => {
        tlsSocket.destroy();
        reject(err);
      });
      tlsSocket.once('secureConnect', () => resolve(tlsSocket));
    });
  }

  private async sendCommand(socket: SmtpSocket, command: string, expectedCode: number): Promise<void> {
    socket.write(`${command}\r\n`);
    await this.readResponse(socket, expectedCode);
  }

  private readResponse(socket: SmtpSocket, expectedCode: number): Promise<string> {
    return new Promise((resolve, reject) => {
      let buffer = '';

      const cleanup = () => {
        socket.removeListener('data', onData);
        socket.removeListener('error', onError);
        socket.removeListener('timeout', onTimeout);
        socket.removeListener('close', onClose);
      };

      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };

      const onTimeout = () => {
        cleanup();
        reject(new Error('Délai de réponse SMTP dépassé'));
      };

      const onClose = () => {
        cleanup();
        reject(new Error('Connexion SMTP fermée prématurément'));
      };

      const onData = (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (line.length < 4) {
            continue;
          }
          const code = Number(line.slice(0, 3));
          const separator = line[3];
          if (Number.isInteger(code) && separator === ' ') {
            cleanup();
            if (code !== expectedCode) {
              reject(new Error(`Réponse SMTP inattendue (${code} au lieu de ${expectedCode})`));
              return;
            }
            resolve(line);
            return;
          }
        }
      };

      socket.on('data', onData);
      socket.once('error', onError);
      socket.once('timeout', onTimeout);
      socket.once('close', onClose);
    });
  }
}
