export type NodeEnvironment = 'development' | 'production' | 'test';
export type JwtExpirationDuration = `${number}${'s' | 'm' | 'h' | 'd'}`;
export type SmsProvider = 'LOG' | 'WEBHOOK' | 'TWILIO';
export type S3SseMode = 'NONE' | 'AES256';

export interface EnvConfig {
  NODE_ENV: NodeEnvironment;
  PORT: number;
  DATABASE_URL: string;
  DATABASE_APP_URL: string;
  CORS_ORIGIN: string;
  APP_PUBLIC_URL: string;
  JWT_PRIVATE_KEY: string;
  JWT_PUBLIC_KEY: string;
  JWT_ACCESS_EXPIRATION: JwtExpirationDuration;
  JWT_REFRESH_EXPIRATION_DAYS: number;
  ENCRYPTION_KEY_VERSION: number;
  ENCRYPTION_MASTER_KEY: string;
  ENCRYPTION_PREVIOUS_KEYS: Record<number, string>;
  HMAC_BLIND_INDEX_KEY: string;
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER: string;
  SMTP_PASS: string;
  SMTP_FROM: string;
  SMS_PROVIDER: SmsProvider;
  SMS_API_URL: string;
  SMS_API_KEY: string;
  SMS_SENDER_ID: string;
  WHATSAPP_API_URL: string;
  WHATSAPP_PHONE_NUMBER_ID: string;
  WHATSAPP_ACCESS_TOKEN: string;
  WHATSAPP_TEMPLATE_NAMESPACE: string;
  REDIS_HOST: string;
  REDIS_PORT: number;
  REDIS_PASSWORD: string;
  S3_ENDPOINT: string;
  S3_REGION: string;
  S3_ACCESS_KEY: string;
  S3_SECRET_KEY: string;
  S3_BUCKET: string;
  S3_FORCE_PATH_STYLE: boolean;
  S3_SSE_MODE: S3SseMode;
  CLAMAV_ENABLED: boolean;
  CLAMAV_REQUIRED: boolean;
  CLAMAV_HOST: string;
  CLAMAV_PORT: number;
}

const VALID_NODE_ENVS: readonly NodeEnvironment[] = ['development', 'production', 'test'];
const VALID_SMS_PROVIDERS: readonly SmsProvider[] = ['LOG', 'WEBHOOK', 'TWILIO'];
const VALID_S3_SSE_MODES: readonly S3SseMode[] = ['NONE', 'AES256'];
const DEFAULT_PORT = 3001;
const DEFAULT_SMTP_PORT = 465;
const DEFAULT_REDIS_PORT = 6379;
const DEFAULT_CLAMAV_PORT = 3310;
const DEFAULT_REFRESH_DAYS = 7;
const DURATION_PATTERN = /^\d+(s|m|h|d)$/;
const HEX_256_PATTERN = /^[0-9a-fA-F]{64}$/;

function requireString(rawEnv: Record<string, unknown>, key: string): string {
  const value = rawEnv[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Variable d'environnement manquante ou vide : ${key}`);
  }
  return value.trim();
}

function optionalString(rawEnv: Record<string, unknown>, key: string, fallback: string): string {
  const value = rawEnv[key];
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return fallback;
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') {
      return true;
    }
    if (normalized === 'false' || normalized === '0') {
      return false;
    }
  }
  throw new Error(`Booléen invalide dans la configuration : ${String(value)}`);
}

function parsePositiveInt(value: unknown, fallback: number, name: string, max = 65535): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw new Error(`${name} invalide : ${String(value)}`);
  }
  return parsed;
}

function parseNodeEnv(value: unknown): NodeEnvironment {
  if (value === undefined) {
    return 'development';
  }
  if (typeof value === 'string' && VALID_NODE_ENVS.includes(value as NodeEnvironment)) {
    return value as NodeEnvironment;
  }
  throw new Error(`NODE_ENV invalide. Valeurs autorisées : ${VALID_NODE_ENVS.join(', ')}`);
}

function parseSmsProvider(value: unknown, apiUrl: string): SmsProvider {
  if (value === undefined || (typeof value === 'string' && value.trim().length === 0)) {
    return apiUrl.length > 0 ? 'WEBHOOK' : 'LOG';
  }
  if (typeof value === 'string' && VALID_SMS_PROVIDERS.includes(value.trim().toUpperCase() as SmsProvider)) {
    return value.trim().toUpperCase() as SmsProvider;
  }
  throw new Error(`SMS_PROVIDER invalide. Valeurs autorisées : ${VALID_SMS_PROVIDERS.join(', ')}`);
}

function parseS3SseMode(value: unknown): S3SseMode {
  if (value === undefined || (typeof value === 'string' && value.trim().length === 0)) {
    return 'NONE';
  }
  if (typeof value === 'string' && VALID_S3_SSE_MODES.includes(value.trim().toUpperCase() as S3SseMode)) {
    return value.trim().toUpperCase() as S3SseMode;
  }
  throw new Error(`S3_SSE_MODE invalide. Valeurs autorisées : ${VALID_S3_SSE_MODES.join(', ')}`);
}

function parsePemKey(rawEnv: Record<string, unknown>, key: string): string {
  const normalized = requireString(rawEnv, key).replace(/\\n/g, '\n');
  if (!normalized.includes('BEGIN ') || !normalized.includes('KEY-----')) {
    throw new Error(`${key} doit être une clé PEM valide`);
  }
  return normalized;
}

function parseHex256Key(rawEnv: Record<string, unknown>, key: string): string {
  const hex = requireString(rawEnv, key);
  if (!HEX_256_PATTERN.test(hex)) {
    throw new Error(`${key} doit être une clé hexadécimale de 64 caractères (256 bits)`);
  }
  return hex;
}

function parseJwtExpiration(value: unknown): JwtExpirationDuration {
  if (value === undefined) {
    return '15m';
  }
  if (typeof value !== 'string' || !DURATION_PATTERN.test(value.trim())) {
    throw new Error('JWT_ACCESS_EXPIRATION invalide (exemples : 15m, 1h)');
  }
  return value.trim() as JwtExpirationDuration;
}

function parsePreviousKeys(value: unknown): Record<number, string> {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return {};
  }
  const parsed: unknown = JSON.parse(value);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('ENCRYPTION_PREVIOUS_KEYS doit être un objet JSON { "version": "hex64" }');
  }
  const result: Record<number, string> = {};
  for (const [k, v] of Object.entries(parsed)) {
    const version = Number(k);
    if (!Number.isInteger(version) || typeof v !== 'string' || !HEX_256_PATTERN.test(v)) {
      throw new Error(`Clé historique invalide pour la version ${k}`);
    }
    result[version] = v;
  }
  return result;
}

export function validateEnv(rawEnv: Record<string, unknown>): EnvConfig {
  const nodeEnv = parseNodeEnv(rawEnv['NODE_ENV']);
  const databaseUrl = requireString(rawEnv, 'DATABASE_URL');
  const redisPassword =
    nodeEnv === 'production'
      ? requireString(rawEnv, 'REDIS_PASSWORD')
      : optionalString(rawEnv, 'REDIS_PASSWORD', 'fasohack_redis_dev');
  const s3AccessKey =
    nodeEnv === 'production'
      ? requireString(rawEnv, 'S3_ACCESS_KEY')
      : optionalString(rawEnv, 'S3_ACCESS_KEY', 'fasohack_minio');
  const s3SecretKey =
    nodeEnv === 'production'
      ? requireString(rawEnv, 'S3_SECRET_KEY')
      : optionalString(rawEnv, 'S3_SECRET_KEY', 'fasohack_minio_secret');
  const smtpPort = parsePositiveInt(rawEnv['SMTP_PORT'], DEFAULT_SMTP_PORT, 'SMTP_PORT');
  const smtpUser = optionalString(rawEnv, 'SMTP_USER', '');
  const smsApiUrl = optionalString(rawEnv, 'SMS_API_URL', '');
  const clamavEnabled = parseBoolean(rawEnv['CLAMAV_ENABLED'], false);
  const clamavRequired = parseBoolean(rawEnv['CLAMAV_REQUIRED'], nodeEnv === 'production');

  if (nodeEnv === 'production' && clamavRequired && !clamavEnabled) {
    throw new Error('CLAMAV_ENABLED doit être activé en production lorsque CLAMAV_REQUIRED=true (RG39).');
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: parsePositiveInt(rawEnv['PORT'], DEFAULT_PORT, 'PORT'),
    DATABASE_URL: databaseUrl,
    DATABASE_APP_URL: optionalString(rawEnv, 'DATABASE_APP_URL', databaseUrl),
    CORS_ORIGIN: requireString(rawEnv, 'CORS_ORIGIN'),
    APP_PUBLIC_URL: optionalString(rawEnv, 'APP_PUBLIC_URL', 'http://localhost:3000'),
    JWT_PRIVATE_KEY: parsePemKey(rawEnv, 'JWT_PRIVATE_KEY'),
    JWT_PUBLIC_KEY: parsePemKey(rawEnv, 'JWT_PUBLIC_KEY'),
    JWT_ACCESS_EXPIRATION: parseJwtExpiration(rawEnv['JWT_ACCESS_EXPIRATION']),
    JWT_REFRESH_EXPIRATION_DAYS: parsePositiveInt(
      rawEnv['JWT_REFRESH_EXPIRATION_DAYS'],
      DEFAULT_REFRESH_DAYS,
      'JWT_REFRESH_EXPIRATION_DAYS',
      90,
    ),
    ENCRYPTION_KEY_VERSION: parsePositiveInt(
      rawEnv['ENCRYPTION_KEY_VERSION'],
      1,
      'ENCRYPTION_KEY_VERSION',
      10000,
    ),
    ENCRYPTION_MASTER_KEY: parseHex256Key(rawEnv, 'ENCRYPTION_MASTER_KEY'),
    ENCRYPTION_PREVIOUS_KEYS: parsePreviousKeys(rawEnv['ENCRYPTION_PREVIOUS_KEYS']),
    HMAC_BLIND_INDEX_KEY: parseHex256Key(rawEnv, 'HMAC_BLIND_INDEX_KEY'),
    SMTP_HOST: optionalString(rawEnv, 'SMTP_HOST', 'smtp.gmail.com'),
    SMTP_PORT: smtpPort,
    SMTP_SECURE: parseBoolean(rawEnv['SMTP_SECURE'], smtpPort === 465),
    SMTP_USER: smtpUser,
    SMTP_PASS: optionalString(rawEnv, 'SMTP_PASS', ''),
    SMTP_FROM: optionalString(
      rawEnv,
      'SMTP_FROM',
      smtpUser.length > 0 ? `FasoHack <${smtpUser}>` : 'no-reply@fasohack.bf',
    ),
    SMS_PROVIDER: parseSmsProvider(rawEnv['SMS_PROVIDER'], smsApiUrl),
    SMS_API_URL: smsApiUrl,
    SMS_API_KEY: optionalString(rawEnv, 'SMS_API_KEY', ''),
    SMS_SENDER_ID: optionalString(rawEnv, 'SMS_SENDER_ID', 'FasoHack'),
    WHATSAPP_API_URL: optionalString(rawEnv, 'WHATSAPP_API_URL', 'https://graph.facebook.com/v21.0'),
    WHATSAPP_PHONE_NUMBER_ID: optionalString(rawEnv, 'WHATSAPP_PHONE_NUMBER_ID', ''),
    WHATSAPP_ACCESS_TOKEN: optionalString(rawEnv, 'WHATSAPP_ACCESS_TOKEN', ''),
    WHATSAPP_TEMPLATE_NAMESPACE: optionalString(rawEnv, 'WHATSAPP_TEMPLATE_NAMESPACE', ''),
    REDIS_HOST: optionalString(rawEnv, 'REDIS_HOST', 'localhost'),
    REDIS_PORT: parsePositiveInt(rawEnv['REDIS_PORT'], DEFAULT_REDIS_PORT, 'REDIS_PORT'),
    REDIS_PASSWORD: redisPassword,
    S3_ENDPOINT: optionalString(rawEnv, 'S3_ENDPOINT', 'http://localhost:9000'),
    S3_REGION: optionalString(rawEnv, 'S3_REGION', 'us-east-1'),
    S3_ACCESS_KEY: s3AccessKey,
    S3_SECRET_KEY: s3SecretKey,
    S3_BUCKET: optionalString(rawEnv, 'S3_BUCKET', 'fasohack-submissions'),
    S3_FORCE_PATH_STYLE: parseBoolean(rawEnv['S3_FORCE_PATH_STYLE'], true),
    S3_SSE_MODE: parseS3SseMode(rawEnv['S3_SSE_MODE']),
    CLAMAV_ENABLED: clamavEnabled,
    CLAMAV_REQUIRED: clamavRequired,
    CLAMAV_HOST: optionalString(rawEnv, 'CLAMAV_HOST', 'localhost'),
    CLAMAV_PORT: parsePositiveInt(rawEnv['CLAMAV_PORT'], DEFAULT_CLAMAV_PORT, 'CLAMAV_PORT'),
  };
}
