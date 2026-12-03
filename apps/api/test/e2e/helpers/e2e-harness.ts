import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  GlobalRole,
  LanguageCode,
  PrismaClient,
  ProfileType,
  UserStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';
import * as cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { authenticator } from 'otplib';
import { AppModule } from '../../../src/app.module';
import { PrismaService } from '../../../src/database/prisma/prisma.service';
import { SessionService } from '../../../src/modules/auth/session.service';
import { CryptoService } from '../../../src/shared/crypto/crypto.service';
import { MailerService } from '../../../src/shared/mail/mailer.service';

export interface ApiResponse<T = unknown> {
  status: number;
  data: T;
  cookies: Record<string, string>;
}

export interface E2eTestContext {
  app: INestApplication;
  baseUrl: string;
  prisma: PrismaService;
  superDb: PrismaClient;
  cryptoService: CryptoService;
  sessionService: SessionService;
  mailerService: MailerService;
  runId: string;
  request: <T = unknown>(
    path: string,
    options?: {
      method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
      body?: unknown;
      cookie?: string;
    },
  ) => Promise<ApiResponse<T>>;
  createActiveUser: (options?: {
    globalRole?: GlobalRole;
    profileType?: ProfileType;
    withTwoFactor?: boolean;
    password?: string;
  }) => Promise<{
    id: string;
    email: string;
    password: string;
    globalRole: GlobalRole;
    totpSecret: string | null;
    cookie: string;
  }>;
  close: () => Promise<void>;
}

function parseSetCookies(headers: Headers): Record<string, string> {
  const cookies: Record<string, string> = {};
  const rawList =
    typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  for (const entry of rawList) {
    const firstPart = entry.split(';')[0];
    const eqIndex = firstPart.indexOf('=');
    if (eqIndex > 0) {
      const name = firstPart.slice(0, eqIndex).trim();
      const value = firstPart.slice(eqIndex + 1).trim();
      cookies[name] = value;
    }
  }
  return cookies;
}

export function mergeCookieHeader(
  current: string,
  updates: Record<string, string>,
): string {
  const map = new Map<string, string>();
  for (const part of current.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      map.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
    }
  }
  for (const [k, v] of Object.entries(updates)) {
    if (v.length === 0) {
      map.delete(k);
    } else {
      map.set(k, v);
    }
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

export async function createE2eHarness(): Promise<E2eTestContext> {
  process.env.NODE_ENV = 'test';
  process.env.E2E_THROTTLE_LIMIT = '50000';

  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  const prisma = app.get(PrismaService);
  const cryptoService = app.get(CryptoService);
  const sessionService = app.get(SessionService);
  const mailerService = app.get(MailerService);
  const superDb = new PrismaClient({
    datasources: { db: { url: process.env.DATABASE_URL } },
  });
  await superDb.$connect();

  const runId = randomUUID().slice(0, 8);

  const request = async <T = unknown>(
    path: string,
    options?: {
      method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
      body?: unknown;
      cookie?: string;
    },
  ): Promise<ApiResponse<T>> => {
    const headers: Record<string, string> = {};
    if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options?.cookie) {
      headers['Cookie'] = options.cookie;
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method: options?.method ?? 'GET',
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    const text = await response.text();
    let parsed: unknown = text;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }

    return {
      status: response.status,
      data: parsed as T,
      cookies: parseSetCookies(response.headers),
    };
  };

  const createActiveUser: E2eTestContext['createActiveUser'] = async (opts) => {
    const globalRole = opts?.globalRole ?? GlobalRole.USER;
    const profileType = opts?.profileType ?? ProfileType.STUDENT;
    const password = opts?.password ?? 'FasoHack!2026#Test';
    const email = `e2e-${runId}-${randomUUID().slice(0, 8)}@test.fasohack.bf`;
    const emailHash = cryptoService.blindIndex(email);
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

    let totpSecret: string | null = null;
    let twoFactorSecretEncrypted: string | null = null;
    let twoFactorEnabled = false;
    if (opts?.withTwoFactor) {
      totpSecret = authenticator.generateSecret();
      twoFactorSecretEncrypted = cryptoService.encrypt(totpSecret).ciphertext;
      twoFactorEnabled = true;
    }

    const user = await superDb.user.create({
      data: {
        email,
        emailHash,
        passwordHash,
        globalRole,
        status: UserStatus.ACTIVE,
        preferredLanguage: LanguageCode.FR,
        termsAcceptedAt: new Date(),
        privacyAcceptedAt: new Date(),
        twoFactorEnabled,
        twoFactorSecretEncrypted,
        profile: {
          create: {
            firstName: 'Test',
            lastName: `User-${runId}`,
            profileType,
            city: 'Ouagadougou',
          },
        },
      },
      select: { id: true, email: true, globalRole: true },
    });

    const tokens = await sessionService.createSession(
      { id: user.id, email: user.email, globalRole: user.globalRole },
      { userAgent: 'e2e-harness', ipAddress: '127.0.0.1' },
    );

    return {
      id: user.id,
      email: user.email,
      password,
      globalRole: user.globalRole,
      totpSecret,
      cookie: `access_token=${tokens.accessToken}`,
    };
  };

  const close = async (): Promise<void> => {
    await superDb.$disconnect();
    await app.close();
  };

  return {
    app,
    baseUrl,
    prisma,
    superDb,
    cryptoService,
    sessionService,
    mailerService,
    runId,
    request,
    createActiveUser,
    close,
  };
}
