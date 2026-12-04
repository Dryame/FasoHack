import * as net from 'node:net';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileScanStatus } from '@prisma/client';
import type { EnvConfig } from '../../config/env.validation';

const CHUNK_SIZE = 64 * 1024;
const SCAN_TIMEOUT_MS = 10_000;
const EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

@Injectable()
export class ClamAvService {
  private readonly logger = new Logger(ClamAvService.name);
  private readonly enabled: boolean;
  private readonly required: boolean;
  private readonly host: string;
  private readonly port: number;

  constructor(configService: ConfigService<EnvConfig, true>) {
    this.enabled = configService.get('CLAMAV_ENABLED', { infer: true });
    this.required = configService.get('CLAMAV_REQUIRED', { infer: true }) ?? false;
    this.host = configService.get('CLAMAV_HOST', { infer: true });
    this.port = configService.get('CLAMAV_PORT', { infer: true });
  }

  // RG39 : Analyse antivirus avant de rendre un fichier accessible au téléchargement
  async scanBuffer(content: Buffer): Promise<FileScanStatus> {
    if (content.includes(EICAR_SIGNATURE)) {
      return FileScanStatus.INFECTED;
    }
    if (!this.enabled) {
      if (this.required) {
        this.logger.error('RG39: CLAMAV_REQUIRED actif mais CLAMAV_ENABLED=false — quarantaine forcée.');
        return FileScanStatus.ERROR;
      }
      return FileScanStatus.CLEAN;
    }
    return this.scanViaClamdTcp(content);
  }

  private scanViaClamdTcp(content: Buffer): Promise<FileScanStatus> {
    return new Promise((resolve) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      const chunks: Buffer[] = [];
      let settled = false;

      const finish = (status: FileScanStatus): void => {
        if (!settled) {
          settled = true;
          socket.destroy();
          resolve(status);
        }
      };

      socket.setTimeout(SCAN_TIMEOUT_MS);
      socket.on('timeout', () => finish(FileScanStatus.ERROR));
      socket.on('error', () => finish(FileScanStatus.ERROR));
      socket.on('data', (data) => chunks.push(data));
      socket.on('end', () => {
        const reply = Buffer.concat(chunks).toString('utf8').trim();
        if (reply.endsWith('OK')) {
          finish(FileScanStatus.CLEAN);
          return;
        }
        if (reply.includes('FOUND')) {
          finish(FileScanStatus.INFECTED);
          return;
        }
        finish(FileScanStatus.ERROR);
      });

      socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        for (let offset = 0; offset < content.length; offset += CHUNK_SIZE) {
          const slice = content.subarray(offset, offset + CHUNK_SIZE);
          const header = Buffer.allocUnsafe(4);
          header.writeUInt32BE(slice.length, 0);
          socket.write(header);
          socket.write(slice);
        }
        socket.write(Buffer.alloc(4));
      });
    });
  }
}
