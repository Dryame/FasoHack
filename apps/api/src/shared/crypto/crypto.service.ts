import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import type { EnvConfig } from '../../config/env.validation';

export interface EncryptedPayload {
  ciphertext: string;
  keyVersion: number;
}

const AES_ALGORITHM = 'aes-256-gcm';
const GCM_NONCE_BYTES = 12; // 96 bits imposés par §9.5
const GCM_TAG_BYTES = 16;
const PAYLOAD_PARTS_COUNT = 4;

@Injectable()
export class CryptoService {
  private readonly currentVersion: number;
  private readonly keysByVersion: Map<number, Buffer>;
  private readonly hmacKey: Buffer;

  constructor(configService: ConfigService<EnvConfig, true>) {
    this.currentVersion = configService.get('ENCRYPTION_KEY_VERSION', { infer: true });
    const masterHex = configService.get('ENCRYPTION_MASTER_KEY', { infer: true });
    const previousKeys = configService.get('ENCRYPTION_PREVIOUS_KEYS', { infer: true });

    this.keysByVersion = new Map<number, Buffer>();
    this.keysByVersion.set(this.currentVersion, Buffer.from(masterHex, 'hex'));
    for (const [version, hex] of Object.entries(previousKeys)) {
      this.keysByVersion.set(Number(version), Buffer.from(hex, 'hex'));
    }

    const hmacHex = configService.get('HMAC_BLIND_INDEX_KEY', { infer: true });
    this.hmacKey = Buffer.from(hmacHex, 'hex');
  }

  encrypt(plaintext: string): EncryptedPayload {
    const key = this.keysByVersion.get(this.currentVersion);
    if (!key) {
      throw new Error(`Clé de chiffrement introuvable pour la version ${this.currentVersion}`);
    }
    const nonce = crypto.randomBytes(GCM_NONCE_BYTES);
    const cipher = crypto.createCipheriv(AES_ALGORITHM, key, nonce, { authTagLength: GCM_TAG_BYTES });
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const encoded = [
      `v${this.currentVersion}`,
      nonce.toString('base64'),
      authTag.toString('base64'),
      encrypted.toString('base64'),
    ].join(':');
    return { ciphertext: encoded, keyVersion: this.currentVersion };
  }

  decrypt(payload: string, fallbackVersion?: number): string {
    const parts = payload.split(':');
    if (parts.length !== PAYLOAD_PARTS_COUNT) {
      throw new Error('Format de donnée chiffrée invalide');
    }
    const [versionTag, nonceB64, tagB64, dataB64] = parts;
    const version = Number(versionTag.replace(/^v/, '')) || fallbackVersion || this.currentVersion;
    const key = this.keysByVersion.get(version);
    if (!key) {
      throw new Error(`Clé de déchiffrement absente pour la version ${version}`);
    }
    const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, Buffer.from(nonceB64, 'base64'), {
      authTagLength: GCM_TAG_BYTES,
    });
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
    return decrypted.toString('utf8');
  }

  // §9.5 : Hash aveugle HMAC pour recherche sécurisée sans exposer la valeur en clair
  blindIndex(normalizedValue: string): string {
    return crypto.createHmac('sha256', this.hmacKey).update(normalizedValue).digest('hex');
  }

  hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  generateSecureToken(byteLength = 32): string {
    return crypto.randomBytes(byteLength).toString('base64url');
  }
}
