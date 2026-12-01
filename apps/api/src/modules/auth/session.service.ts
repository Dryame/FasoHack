import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { GlobalRole } from '@prisma/client';
import type { EnvConfig } from '../../config/env.validation';
import type { AuthenticatedUser, JwtTokenPurpose } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';

export interface SessionTokens {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

export interface SessionSummary {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  createdAt: Date;
}

const MS_PER_DAY = 86_400_000;
const CHALLENGE_EXPIRATION = '10m';

@Injectable()
export class SessionService {
  private readonly privateKey: string;
  private readonly accessExpiration: EnvConfig['JWT_ACCESS_EXPIRATION'];
  private readonly refreshExpirationDays: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly cryptoService: CryptoService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.privateKey = configService.get('JWT_PRIVATE_KEY', { infer: true });
    this.accessExpiration = configService.get('JWT_ACCESS_EXPIRATION', { infer: true });
    this.refreshExpirationDays = configService.get('JWT_REFRESH_EXPIRATION_DAYS', { infer: true });
  }

  async createSession(
    user: { id: string; email: string; globalRole: GlobalRole },
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<SessionTokens> {
    const rawRefreshToken = this.cryptoService.generateSecureToken(48);
    const expiresAt = new Date(Date.now() + this.refreshExpirationDays * MS_PER_DAY);

    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: this.cryptoService.hashToken(rawRefreshToken),
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
        expiresAt,
      },
    });

    const accessToken = this.signToken(
      { sub: user.id, email: user.email, role: user.globalRole, sid: session.id, purpose: 'ACCESS' },
      this.accessExpiration,
    );

    return {
      sessionId: session.id,
      accessToken,
      refreshToken: rawRefreshToken,
      csrfToken: this.cryptoService.generateSecureToken(24),
    };
  }

  issueChallengeToken(
    user: { id: string; email: string; globalRole: GlobalRole },
    purpose: Exclude<JwtTokenPurpose, 'ACCESS'>,
  ): string {
    return this.signToken(
      { sub: user.id, email: user.email, role: user.globalRole, sid: 'challenge', purpose },
      CHALLENGE_EXPIRATION,
    );
  }

  async rotateRefreshToken(rawRefreshToken: string): Promise<SessionTokens & { user: { id: string; email: string; globalRole: GlobalRole } }> {
    const tokenHash = this.cryptoService.hashToken(rawRefreshToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, email: true, globalRole: true, status: true, deletedAt: true } } },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Jeton de rafraîchissement invalide ou expiré.');
    }
    if (session.user.status !== 'ACTIVE' || session.user.deletedAt !== null) {
      throw new UnauthorizedException('Compte suspendu ou inactif.');
    }

    const nextRefresh = this.cryptoService.generateSecureToken(48);
    const nextExpiry = new Date(Date.now() + this.refreshExpirationDays * MS_PER_DAY);

    await this.prisma.session.update({
      where: { id: session.id },
      data: { tokenHash: this.cryptoService.hashToken(nextRefresh), expiresAt: nextExpiry },
    });

    const accessToken = this.signToken(
      {
        sub: session.user.id,
        email: session.user.email,
        role: session.user.globalRole,
        sid: session.id,
        purpose: 'ACCESS',
      },
      this.accessExpiration,
    );

    return {
      sessionId: session.id,
      accessToken,
      refreshToken: nextRefresh,
      csrfToken: this.cryptoService.generateSecureToken(24),
      user: {
        id: session.user.id,
        email: session.user.email,
        globalRole: session.user.globalRole,
      },
    };
  }

  async listActiveSessions(userId: string): Promise<SessionSummary[]> {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, ipAddress: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const updated = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (updated.count === 0) {
      throw new NotFoundException('Session introuvable.');
    }
  }

  async revokeAllSessions(userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private signToken(payload: AuthenticatedUser, expiresIn: EnvConfig['JWT_ACCESS_EXPIRATION']): string {
    return this.jwtService.sign(payload, {
      algorithm: 'ES256',
      privateKey: this.privateKey,
      expiresIn,
    });
  }
}
