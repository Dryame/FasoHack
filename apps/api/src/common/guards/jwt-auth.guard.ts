import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { GlobalRole, UserStatus } from '@prisma/client';
import type { Request } from 'express';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma/prisma.service';
import { ALLOW_CHALLENGE_KEY, IS_PUBLIC_KEY } from '../decorators/auth.decorators';

export type JwtTokenPurpose = 'ACCESS' | '2FA_CHALLENGE' | '2FA_SETUP_REQUIRED';

export interface AuthenticatedUser {
  sub: string;
  email: string;
  role: GlobalRole;
  sid: string;
  purpose: JwtTokenPurpose;
}

export interface RequestWithUser extends Request {
  user: AuthenticatedUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly publicKey: string;

  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.publicKey = configService.get('JWT_PUBLIC_KEY', { infer: true });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.isRoutePublic(context)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const allowChallenge = this.isChallengeAllowed(context);
    const token = this.extractToken(request, allowChallenge);
    const payload = this.verifyJwt(token);

    if (payload.purpose !== 'ACCESS' && !allowChallenge) {
      throw new UnauthorizedException('Validation de la double authentification requise.');
    }

    await this.assertAccountAndSessionActive(payload);
    request.user = payload;
    return true;
  }

  private isRoutePublic(context: ExecutionContext): boolean {
    return this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) === true;
  }

  private isChallengeAllowed(context: ExecutionContext): boolean {
    return this.reflector.getAllAndOverride<boolean>(ALLOW_CHALLENGE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) === true;
  }

  private extractToken(request: RequestWithUser, allowChallenge: boolean): string {
    const accessToken = request.cookies?.['access_token'] as string | undefined;
    if (accessToken) {
      return accessToken;
    }
    const challengeToken = request.cookies?.['two_factor_challenge'] as string | undefined;
    if (allowChallenge && challengeToken) {
      return challengeToken;
    }
    throw new UnauthorizedException('Accès refusé. Veuillez vous connecter.');
  }

  private verifyJwt(token: string): AuthenticatedUser {
    try {
      return this.jwtService.verify<AuthenticatedUser>(token, {
        algorithms: ['ES256'],
        publicKey: this.publicKey,
      });
    } catch {
      throw new UnauthorizedException('Session expirée ou invalide.');
    }
  }

  private async assertAccountAndSessionActive(payload: AuthenticatedUser): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { status: true, deletedAt: true },
    });

    if (!user || user.status !== UserStatus.ACTIVE || user.deletedAt !== null) {
      throw new UnauthorizedException('Ce compte est inactif, suspendu ou supprimé.');
    }

    if (payload.purpose !== 'ACCESS') {
      return;
    }

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      select: { revokedAt: true, expiresAt: true },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Session révoquée ou expirée.');
    }
  }
}
