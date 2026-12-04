import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AllowTwoFactorChallenge, Public } from '../../common/decorators/auth.decorators';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import type { EnvConfig } from '../../config/env.validation';
import { AuthService } from './auth.service';
import {
  ChangeEmailDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  ResendVerificationDto,
  ResetPasswordDto,
  TwoFactorCodeDto,
  VerifyEmailChangeDto,
  VerifyEmailDto,
} from './dto/auth-actions.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { PasswordResetService } from './password-reset.service';
import { SessionService, type SessionTokens } from './session.service';
import { StepUpAuthService } from '../../shared/security/step-up-auth.service';
import { StepUpConfirmationDto } from './dto/step-up-confirmation.dto';
import { TwoFactorService } from './two-factor.service';

const ACCESS_COOKIE_MAX_AGE_MS = 15 * 60 * 1000;
const CHALLENGE_COOKIE_MAX_AGE_MS = 10 * 60 * 1000;
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

@Controller('auth')
export class AuthController {
  private readonly isProduction: boolean;

  constructor(
    private readonly authService: AuthService,
    private readonly twoFactorService: TwoFactorService,
    private readonly sessionService: SessionService,
    private readonly passwordResetService: PasswordResetService,
    private readonly stepUpAuth: StepUpAuthService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.isProduction = configService.get('NODE_ENV', { infer: true }) === 'production';
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.authService.register(dto, req.ip);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  verifyEmail(@Body() dto: VerifyEmailDto, @Req() req: Request) {
    return this.authService.verifyEmail(dto.token, req.ip);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  resendVerification(@Body() dto: ResendVerificationDto) {
    return this.authService.resendVerification(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const outcome = await this.authService.login(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });

    if (outcome.tokens) {
      this.setSessionCookies(res, outcome.tokens);
    } else if (outcome.challengeToken) {
      this.setChallengeCookie(res, outcome.challengeToken);
    }

    return { status: outcome.status, message: outcome.message, user: outcome.user };
  }

  @AllowTwoFactorChallenge()
  @Post('2fa/generate')
  generate2FA(@Req() req: RequestWithUser) {
    return this.twoFactorService.generateSecret(req.user.sub);
  }

  @AllowTwoFactorChallenge()
  @Post('2fa/enable')
  @HttpCode(HttpStatus.OK)
  async enable2FA(
    @Req() req: RequestWithUser,
    @Body() dto: TwoFactorCodeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.twoFactorService.enable2FA(req.user.sub, dto.code, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    res.clearCookie('two_factor_challenge');
    this.setSessionCookies(res, result.tokens);
    return { message: result.message, backupCodes: result.backupCodes };
  }

  @AllowTwoFactorChallenge()
  @Post('2fa/verify')
  @HttpCode(HttpStatus.OK)
  async verify2FA(
    @Req() req: RequestWithUser,
    @Body() dto: TwoFactorCodeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.twoFactorService.verifyLoginChallenge(req.user.sub, dto.code, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    res.clearCookie('two_factor_challenge');
    this.setSessionCookies(res, result.tokens);
    return { message: 'Connexion 2FA réussie.', user: result.user };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.cookies?.['refresh_token'] as string | undefined;
    if (!refreshToken) {
      throw new UnauthorizedException('Jeton de rafraîchissement absent.');
    }
    const result = await this.sessionService.rotateRefreshToken(refreshToken);
    this.setSessionCookies(res, result);
    return { message: 'Session rafraîchie.', user: result.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: RequestWithUser, @Res({ passthrough: true }) res: Response) {
    await this.sessionService.revokeSession(req.user.sub, req.user.sid);
    this.clearAuthCookies(res);
    return { message: 'Déconnexion réussie.' };
  }

  @Get('sessions')
  listSessions(@Req() req: RequestWithUser) {
    return this.sessionService.listActiveSessions(req.user.sub);
  }

  @Delete('sessions/:id')
  revokeSession(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) sessionId: string) {
    return this.sessionService.revokeSession(req.user.sub, sessionId);
  }

  @Delete('sessions')
  async revokeAll(@Req() req: RequestWithUser, @Res({ passthrough: true }) res: Response) {
    await this.sessionService.revokeAllSessions(req.user.sub);
    this.clearAuthCookies(res);
    return { message: 'Toutes les sessions ont été révoquées.' };
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.passwordResetService.requestReset(dto.email);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.passwordResetService.resetPassword(dto.token, dto.newPassword, req.ip);
  }

  @Get('me')
  getProfile(@Req() req: RequestWithUser) {
    return { user: req.user };
  }

  @Get('me/export')
  @Header('Content-Type', 'application/json; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="fasohack-personal-data.json"')
  exportMyData(@Req() req: RequestWithUser) {
    return this.authService.exportPersonalData(req.user.sub, req.ip);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  changePassword(@Req() req: RequestWithUser, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(req.user.sub, req.user.sid, dto, req.ip);
  }

  @Post('change-email')
  @HttpCode(HttpStatus.OK)
  async changeEmail(@Req() req: RequestWithUser, @Body() dto: ChangeEmailDto) {
    await this.stepUpAuth.assertConfirmed(req.user.sub, dto);
    return this.authService.requestEmailChange(req.user.sub, dto.newEmail, req.ip);
  }

  @Public()
  @Post('verify-email-change')
  @HttpCode(HttpStatus.OK)
  verifyEmailChange(@Body() dto: VerifyEmailChangeDto, @Req() req: Request) {
    return this.authService.verifyEmailChange(dto.token, req.ip);
  }

  @Post('upgrade-client-admin')
  @HttpCode(HttpStatus.OK)
  async upgradeClientAdmin(
    @Req() req: RequestWithUser,
    @Body() dto: TwoFactorCodeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.upgradeToClientAdmin(req.user.sub, dto.code, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    this.setSessionCookies(res, result.tokens);
    return { message: result.message, user: result.user };
  }

  @Post('anonymize')
  async anonymize(
    @Req() req: RequestWithUser,
    @Body() dto: StepUpConfirmationDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.stepUpAuth.assertConfirmed(req.user.sub, dto);
    const result = await this.authService.anonymizeAccount(req.user.sub, req.ip);
    this.clearAuthCookies(res);
    return result;
  }

  private setSessionCookies(res: Response, tokens: SessionTokens): void {
    res.cookie('access_token', tokens.accessToken, {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'lax',
      maxAge: ACCESS_COOKIE_MAX_AGE_MS,
    });
    res.cookie('refresh_token', tokens.refreshToken, {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'lax',
      path: '/api/v1/auth/refresh',
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    });
    res.cookie('csrf_token', tokens.csrfToken, {
      httpOnly: false,
      secure: this.isProduction,
      sameSite: 'lax',
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    });
  }

  private setChallengeCookie(res: Response, token: string): void {
    res.cookie('two_factor_challenge', token, {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'lax',
      maxAge: CHALLENGE_COOKIE_MAX_AGE_MS,
    });
  }

  private clearAuthCookies(res: Response): void {
    res.clearCookie('access_token');
    res.clearCookie('refresh_token', { path: '/api/v1/auth/refresh' });
    res.clearCookie('two_factor_challenge');
    res.clearCookie('csrf_token');
  }
}
