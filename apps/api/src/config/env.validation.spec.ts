import * as crypto from 'crypto';
import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'P-256',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const validBaseEnv: Record<string, unknown> = {
    NODE_ENV: 'test',
    PORT: '3001',
    DATABASE_URL: 'postgresql://postgres:password@localhost:5433/fasohack',
    CORS_ORIGIN: 'http://localhost:3000',
    JWT_PRIVATE_KEY: privateKey.replace(/\n/g, '\\n'),
    JWT_PUBLIC_KEY: publicKey.replace(/\n/g, '\\n'),
    JWT_ACCESS_EXPIRATION: '15m',
    ENCRYPTION_MASTER_KEY: 'a'.repeat(64),
    HMAC_BLIND_INDEX_KEY: 'b'.repeat(64),
  };

  it('valide une configuration asymétrique et de chiffrement complète', () => {
    const config = validateEnv(validBaseEnv);
    expect(config.PORT).toBe(3001);
    expect(config.JWT_PRIVATE_KEY).toContain('BEGIN PRIVATE KEY');
    expect(config.ENCRYPTION_MASTER_KEY).toHaveLength(64);
  });

  it('rejette une clé AES-256-GCM de longueur invalide', () => {
    expect(() =>
      validateEnv({ ...validBaseEnv, ENCRYPTION_MASTER_KEY: 'deadbeef' }),
    ).toThrow('ENCRYPTION_MASTER_KEY');
  });

  it('rejette une clé PEM malformée', () => {
    expect(() =>
      validateEnv({ ...validBaseEnv, JWT_PUBLIC_KEY: 'not-a-pem' }),
    ).toThrow('JWT_PUBLIC_KEY');
  });

  it('refuse le démarrage en production si CLAMAV_REQUIRED=true et CLAMAV_ENABLED=false', () => {
    expect(() =>
      validateEnv({
        ...validBaseEnv,
        NODE_ENV: 'production',
        REDIS_PASSWORD: 'secret-redis-password',
        S3_ACCESS_KEY: 'prod-key',
        S3_SECRET_KEY: 'prod-secret',
        CLAMAV_REQUIRED: 'true',
        CLAMAV_ENABLED: 'false',
      }),
    ).toThrow('CLAMAV_ENABLED');
  });
});
