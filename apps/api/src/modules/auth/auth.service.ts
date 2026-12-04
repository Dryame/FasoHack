import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GlobalRole, LanguageCode, TokenPurpose, UserStatus, type User } from '@prisma/client';
import * as argon2 from 'argon2';
import { authenticator } from 'otplib';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';
import { MailerService } from '../../shared/mail/mailer.service';
import { AuditService } from '../audit/audit.service';
import { LoginDto } from './dto/login.dto';
import type { ChangePasswordDto } from './dto/auth-actions.dto';
import { RegisterDto } from './dto/register.dto';
import { SessionService, type SessionTokens } from './session.service';

const MAX_FAILED_ATTEMPTS = 5; // AUT-06 & §11.2
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
// Hash Argon2id valide de 32 octets pour comparaison en temps constant (anti-énumération)
const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHRmb3J0aW1pbmc$bW9ja2hhc2gzMmJ5dGVzZm9yY29uc3RhbnR0aW1lMTI';

export interface LoginOutcome {
  status: 'AUTHENTICATED' | 'TWO_FACTOR_REQUIRED' | 'TWO_FACTOR_SETUP_REQUIRED';
  message: string;
  user: { id: string; email: string; globalRole: GlobalRole };
  tokens?: SessionTokens;
  challengeToken?: string;
}

@Injectable()
export class AuthService {
  private readonly appPublicUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly mailerService: MailerService,
    private readonly sessionService: SessionService,
    private readonly auditService: AuditService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.appPublicUrl = configService.get('APP_PUBLIC_URL', { infer: true });
  }

  async register(dto: RegisterDto, ipAddress?: string) {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const emailHash = this.cryptoService.blindIndex(normalizedEmail);

    const existing = await this.prisma.user.findUnique({ where: { emailHash } });
    if (existing) {
      throw new ConflictException('Un compte avec cet e-mail existe déjà.');
    }

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    const rawVerifyToken = this.cryptoService.generateSecureToken(32);
    const acceptedAt = new Date();

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: normalizedEmail,
          emailHash,
          passwordHash,
          globalRole: dto.globalRole,
          preferredLanguage: dto.preferredLanguage ?? LanguageCode.FR,
          termsAcceptedAt: acceptedAt,
          privacyAcceptedAt: acceptedAt,
          profile: {
            create: {
              firstName: dto.firstName.trim(),
              lastName: dto.lastName.trim(),
              profileType: dto.profileType,
            },
          },
        },
        select: { id: true, email: true, globalRole: true, status: true, createdAt: true, profile: true },
      });

      await tx.verificationToken.create({
        data: {
          userId: created.id,
          purpose: TokenPurpose.EMAIL_VERIFICATION,
          tokenHash: this.cryptoService.hashToken(rawVerifyToken),
          expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
        },
      });

      await this.auditService.record(
        { actorId: created.id, action: 'AUTH_REGISTER', targetType: 'User', targetId: created.id, ipAddress },
        tx,
      );
      return created;
    });

    await this.sendVerificationEmail(user.email, rawVerifyToken);
    return { message: 'Compte créé. Vérifiez votre boîte e-mail pour activer votre compte.', user };
  }

  async verifyEmail(rawToken: string, ipAddress?: string): Promise<{ message: string }> {
    const tokenHash = this.cryptoService.hashToken(rawToken);
    const record = await this.prisma.verificationToken.findUnique({ where: { tokenHash } });

    if (
      !record ||
      record.purpose !== TokenPurpose.EMAIL_VERIFICATION ||
      record.usedAt !== null ||
      record.expiresAt <= new Date()
    ) {
      throw new BadRequestException('Lien de vérification invalide ou expiré.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
      await tx.user.update({ where: { id: record.userId }, data: { status: UserStatus.ACTIVE } });
      await this.auditService.record(
        { actorId: record.userId, action: 'AUTH_EMAIL_VERIFIED', targetType: 'User', targetId: record.userId, ipAddress },
        tx,
      );
    });

    return { message: 'Adresse e-mail vérifiée. Vous pouvez maintenant vous connecter.' };
  }

  async resendVerification(rawEmail: string): Promise<{ message: string }> {
    const emailHash = this.cryptoService.blindIndex(rawEmail.toLowerCase().trim());
    const user = await this.prisma.user.findUnique({ where: { emailHash } });

    if (user && user.status === UserStatus.PENDING_VERIFICATION && user.deletedAt === null) {
      const rawToken = this.cryptoService.generateSecureToken(32);
      await this.prisma.verificationToken.create({
        data: {
          userId: user.id,
          purpose: TokenPurpose.EMAIL_VERIFICATION,
          tokenHash: this.cryptoService.hashToken(rawToken),
          expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
        },
      });
      await this.sendVerificationEmail(user.email, rawToken);
    }

    return { message: "Si un compte est en attente de vérification, un nouvel e-mail a été envoyé." };
  }

  async login(dto: LoginDto, meta: { userAgent?: string; ipAddress?: string }): Promise<LoginOutcome> {
    const emailHash = this.cryptoService.blindIndex(dto.email.toLowerCase().trim());
    const user = await this.prisma.user.findUnique({ where: { emailHash } });

    if (!user) {
      await argon2.verify(DUMMY_ARGON2_HASH, dto.password).catch(() => false);
      throw new UnauthorizedException('Identifiants invalides.');
    }

    this.assertNotLocked(user);
    const isPasswordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!isPasswordValid) {
      await this.handleFailedLogin(user, meta.ipAddress);
      throw new UnauthorizedException('Identifiants invalides.');
    }

    this.assertAccountEligible(user);
    await this.resetFailureCounterIfNeeded(user);

    const userSummary = { id: user.id, email: user.email, globalRole: user.globalRole };

    if (user.twoFactorEnabled) {
      return {
        status: 'TWO_FACTOR_REQUIRED',
        message: 'Code de double authentification requis.',
        user: userSummary,
        challengeToken: this.sessionService.issueChallengeToken(userSummary, '2FA_CHALLENGE'),
      };
    }

    // RG04 : 2FA obligatoire pour CLIENT_ADMIN et SUPER_ADMIN, onboarding guidé sans deadlock
    if (user.globalRole === GlobalRole.CLIENT_ADMIN || user.globalRole === GlobalRole.SUPER_ADMIN) {
      return {
        status: 'TWO_FACTOR_SETUP_REQUIRED',
        message: 'Activation de la double authentification requise avant accès complet.',
        user: userSummary,
        challengeToken: this.sessionService.issueChallengeToken(userSummary, '2FA_SETUP_REQUIRED'),
      };
    }

    const tokens = await this.sessionService.createSession(userSummary, meta);
    return { status: 'AUTHENTICATED', message: 'Connexion réussie.', user: userSummary, tokens };
  }

  // §16.1 #6 : Passage user -> client_admin après activation du 2FA (irréversible si organisation administrée)
  async upgradeToClientAdmin(
    userId: string,
    code: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<{ message: string; user: { id: string; email: string; globalRole: GlobalRole }; tokens: SessionTokens }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== UserStatus.ACTIVE || user.deletedAt !== null) {
      throw new UnauthorizedException('Compte introuvable ou inactif.');
    }
    if (user.globalRole !== GlobalRole.USER) {
      throw new BadRequestException('Seul un compte user peut évoluer vers client_admin.');
    }
    if (!user.twoFactorEnabled || !user.twoFactorSecretEncrypted) {
      throw new BadRequestException(
        'RG04: Activez d’abord la double authentification (2FA) avant de passer administrateur client.',
      );
    }

    const secret = this.cryptoService.decrypt(user.twoFactorSecretEncrypted, user.twoFactorKeyVersion);
    if (!authenticator.verify({ token: code.trim(), secret })) {
      throw new UnauthorizedException('Code 2FA invalide.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { globalRole: GlobalRole.CLIENT_ADMIN },
      });
      await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.auditService.record(
        {
          actorId: user.id,
          action: 'ACCOUNT_UPGRADED_CLIENT_ADMIN',
          targetType: 'User',
          targetId: user.id,
          ipAddress: meta.ipAddress,
        },
        tx,
      );
    });

    const userSummary = { id: user.id, email: user.email, globalRole: GlobalRole.CLIENT_ADMIN };
    const tokens = await this.sessionService.createSession(userSummary, meta);
    return {
      message: 'Compte promu Administrateur Client avec succès.',
      user: userSummary,
      tokens,
    };
  }

  async anonymizeAccount(userId: string, ipAddress?: string): Promise<{ message: string }> {
    const anonymizedEmail = `deleted_${userId}@anonymized.local`;
    const emailHash = this.cryptoService.blindIndex(anonymizedEmail);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          email: anonymizedEmail,
          emailHash,
          passwordHash: 'DELETED_ACCOUNT',
          status: UserStatus.SUSPENDED,
          twoFactorEnabled: false,
          twoFactorSecretEncrypted: null,
          deletedAt: new Date(),
          profile: {
            update: { firstName: 'Utilisateur', lastName: 'Anonymisé', bio: null, city: null, institution: null },
          },
        },
      });
      await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.twoFactorBackupCode.deleteMany({ where: { userId } });
      await this.auditService.record(
        { actorId: userId, action: 'ACCOUNT_ANONYMIZED', targetType: 'User', targetId: userId, ipAddress },
        tx,
      );
    });

    return { message: 'Compte anonymisé avec succès.' };
  }

  // AUT-08 : Changement de mot de passe authentifié avec révocation des autres sessions
  async changePassword(
    userId: string,
    currentSessionId: string,
    dto: ChangePasswordDto,
    ipAddress?: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Compte introuvable.');
    }
    this.assertAccountEligible(user);

    const validCurrent = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!validCurrent) {
      throw new UnauthorizedException('Mot de passe actuel incorrect.');
    }

    if (user.twoFactorEnabled) {
      if (!user.twoFactorSecretEncrypted || !dto.totpCode) {
        throw new UnauthorizedException('Code 2FA requis pour modifier votre mot de passe.');
      }
      const secret = this.cryptoService.decrypt(
        user.twoFactorSecretEncrypted,
        user.twoFactorKeyVersion,
      );
      if (!authenticator.verify({ token: dto.totpCode, secret })) {
        throw new UnauthorizedException('Code 2FA invalide.');
      }
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('Le nouveau mot de passe doit être différent de l’actuel.');
    }

    const newPasswordHash = await argon2.hash(dto.newPassword, { type: argon2.argon2id });

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newPasswordHash, failedLoginAttempts: 0, lockedUntil: null },
      });
      await tx.session.updateMany({
        where: { userId, revokedAt: null, id: { not: currentSessionId } },
        data: { revokedAt: new Date() },
      });
      await this.auditService.record(
        {
          actorId: userId,
          action: 'AUTH_PASSWORD_CHANGED',
          targetType: 'User',
          targetId: userId,
          ipAddress,
        },
        tx,
      );
    });

    await this.mailerService.sendMail({
      to: user.email,
      subject: 'FasoHack — Mot de passe modifié',
      text: 'Votre mot de passe FasoHack vient d’être modifié. Vos autres sessions ont été déconnectées.',
    });

    return { message: 'Mot de passe mis à jour. Vos autres sessions ont été déconnectées.' };
  }

  // AUT-08 : Demande de changement d’adresse e-mail (vérification nouveau mail + alerte ancien mail)
  async requestEmailChange(
    userId: string,
    newEmailRaw: string,
    ipAddress?: string,
  ): Promise<{ message: string }> {
    const normalizedNewEmail = newEmailRaw.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Compte introuvable.');
    }
    this.assertAccountEligible(user);

    const newEmailHash = this.cryptoService.blindIndex(normalizedNewEmail);
    if (newEmailHash === user.emailHash) {
      throw new BadRequestException('Cette adresse e-mail est déjà associée à votre compte.');
    }

    const existing = await this.prisma.user.findUnique({ where: { emailHash: newEmailHash } });
    if (existing) {
      throw new ConflictException('Un compte avec cette adresse e-mail existe déjà.');
    }

    const encrypted = this.cryptoService.encrypt(
      JSON.stringify({
        purpose: 'EMAIL_CHANGE',
        userId: user.id,
        oldEmailHash: user.emailHash,
        newEmail: normalizedNewEmail,
        exp: Date.now() + EMAIL_VERIFY_TTL_MS,
      }),
    );
    const urlToken = Buffer.from(encrypted.ciphertext, 'utf8').toString('base64url');
    const confirmLink = `${this.appPublicUrl}/verify-email?mode=email-change&token=${encodeURIComponent(urlToken)}`;

    await this.auditService.record({
      actorId: userId,
      action: 'AUTH_EMAIL_CHANGE_REQUESTED',
      targetType: 'User',
      targetId: userId,
      ipAddress,
    });

    await this.mailerService.sendMail({
      to: normalizedNewEmail,
      subject: 'FasoHack — Confirmez votre nouvelle adresse e-mail',
      text: `Cliquez sur ce lien valable 24 heures pour confirmer votre nouvelle adresse e-mail : ${confirmLink}`,
    });
    await this.mailerService.sendMail({
      to: user.email,
      subject: 'FasoHack — Demande de changement d’adresse e-mail',
      text: 'Une demande de changement d’adresse e-mail a été initiée sur votre compte FasoHack.',
    });

    return { message: 'Un lien de confirmation a été envoyé à votre nouvelle adresse e-mail.' };
  }

  // AUT-08 : Confirmation du changement d’e-mail par lien chiffré à usage unique
  async verifyEmailChange(rawToken: string, ipAddress?: string): Promise<{ message: string }> {
    let payload: {
      purpose?: string;
      userId?: string;
      oldEmailHash?: string;
      newEmail?: string;
      exp?: number;
    };
    try {
      const encryptedCiphertext = Buffer.from(rawToken, 'base64url').toString('utf8');
      payload = JSON.parse(this.cryptoService.decrypt(encryptedCiphertext)) as typeof payload;
    } catch {
      throw new BadRequestException('Lien de changement d’e-mail invalide ou corrompu.');
    }

    if (
      payload.purpose !== 'EMAIL_CHANGE' ||
      !payload.userId ||
      !payload.oldEmailHash ||
      !payload.newEmail ||
      !payload.exp ||
      payload.exp <= Date.now()
    ) {
      throw new BadRequestException('Lien de changement d’e-mail invalide ou expiré.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || user.deletedAt !== null || user.status !== UserStatus.ACTIVE) {
      throw new BadRequestException('Compte inactif ou introuvable.');
    }
    if (user.emailHash !== payload.oldEmailHash) {
      throw new BadRequestException('Ce lien de changement d’e-mail a déjà été utilisé ou est obsolète.');
    }

    const newEmail = payload.newEmail.toLowerCase().trim();
    const newEmailHash = this.cryptoService.blindIndex(newEmail);

    await this.prisma.$transaction(async (tx) => {
      const collision = await tx.user.findUnique({ where: { emailHash: newEmailHash } });
      if (collision && collision.id !== user.id) {
        throw new ConflictException('Cette adresse e-mail est déjà utilisée par un autre compte.');
      }

      await tx.user.update({
        where: { id: user.id },
        data: { email: newEmail, emailHash: newEmailHash },
      });

      const emailChannel = await tx.userChannel.findUnique({
        where: { userId_channel: { userId: user.id, channel: 'EMAIL' } },
      });
      if (emailChannel) {
        const encryptedDest = this.cryptoService.encrypt(newEmail);
        await tx.userChannel.update({
          where: { id: emailChannel.id },
          data: {
            identifierEncrypted: encryptedDest.ciphertext,
            keyVersion: encryptedDest.keyVersion,
            identifierHash: newEmailHash,
            isVerified: true,
          },
        });
      }

      await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.auditService.record(
        {
          actorId: user.id,
          action: 'AUTH_EMAIL_CHANGED',
          targetType: 'User',
          targetId: user.id,
          ipAddress,
        },
        tx,
      );
    });

    return {
      message: 'Adresse e-mail mise à jour avec succès. Veuillez vous reconnecter avec votre nouvelle adresse.',
    };
  }

  // AUT-12 : Export portable des données personnelles (Loi N° 001-2021/AN - Burkina Faso)
  async exportPersonalData(userId: string, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        globalRole: true,
        status: true,
        preferredLanguage: true,
        twoFactorEnabled: true,
        termsAcceptedAt: true,
        privacyAcceptedAt: true,
        createdAt: true,
        updatedAt: true,
        profile: true,
        channels: true,
        notificationPreferences: true,
        opportunitySubscriptions: true,
        organizationMemberships: {
          include: {
            organization: { select: { id: true, name: true, slug: true, type: true } },
            contextualRole: { select: { code: true } },
          },
        },
        teamMemberships: {
          include: {
            team: { select: { id: true, name: true } },
            contextualRole: { select: { code: true } },
          },
        },
        participationMemberships: {
          include: {
            participation: {
              select: {
                id: true,
                status: true,
                submissionStatus: true,
                hackathon: { select: { id: true, slug: true, status: true } },
              },
            },
          },
        },
        authoredSubmissions: {
          select: {
            id: true,
            projectId: true,
            version: true,
            title: true,
            submittedAt: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Compte introuvable.');
    }

    const auditLogs = await this.prisma.auditLog.findMany({
      where: { actorId: userId },
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        reason: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 250,
    });

    const channels = user.channels.map((ch) => {
      let destination: string | null = null;
      try {
        destination = this.cryptoService.decrypt(
          ch.identifierEncrypted,
          ch.keyVersion,
        );
      } catch {
        destination = null;
      }
      return {
        channel: ch.channel,
        destination,
        isVerified: ch.isVerified,
        consentedAt: ch.consentedAt,
        consentRevokedAt: ch.consentRevokedAt,
      };
    });

    await this.auditService.record({
      actorId: userId,
      action: 'ACCOUNT_DATA_EXPORTED',
      targetType: 'User',
      targetId: userId,
      ipAddress,
    });

    return {
      exportedAt: new Date().toISOString(),
      legalReference: 'Loi N° 001-2021/AN relative à la protection des données à caractère personnel (Burkina Faso)',
      account: {
        id: user.id,
        email: user.email,
        globalRole: user.globalRole,
        status: user.status,
        preferredLanguage: user.preferredLanguage,
        twoFactorEnabled: user.twoFactorEnabled,
        termsAcceptedAt: user.termsAcceptedAt,
        privacyAcceptedAt: user.privacyAcceptedAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      profile: user.profile,
      channels,
      notificationPreferences: user.notificationPreferences,
      opportunitySubscriptions: user.opportunitySubscriptions,
      organizations: user.organizationMemberships,
      teams: user.teamMemberships,
      participations: user.participationMemberships,
      authoredSubmissions: user.authoredSubmissions,
      recentAuditActivity: auditLogs,
    };
  }

  private assertNotLocked(user: User): void {
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Compte temporairement verrouillé suite à trop d’échecs. Réessayez plus tard.');
    }
  }

  private assertAccountEligible(user: User): void {
    if (user.status !== UserStatus.ACTIVE || user.deletedAt !== null) {
      throw new UnauthorizedException('Ce compte est inactif, suspendu ou non vérifié.');
    }
  }

  private async handleFailedLogin(user: User, ipAddress?: string): Promise<void> {
    const attempts = user.failedLoginAttempts + 1;
    const shouldLock = attempts >= MAX_FAILED_ATTEMPTS;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: attempts,
        lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null,
      },
    });

    await this.auditService.record({
      actorId: user.id,
      action: shouldLock ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
      targetType: 'User',
      targetId: user.id,
      ipAddress,
    });
  }

  private async resetFailureCounterIfNeeded(user: User): Promise<void> {
    if (user.failedLoginAttempts > 0 || user.lockedUntil !== null) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }
  }

  private async sendVerificationEmail(email: string, rawToken: string): Promise<void> {
    const link = `${this.appPublicUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
    await this.mailerService.sendMail({
      to: email,
      subject: 'FasoHack — Vérification de votre adresse e-mail',
      text: `Bienvenue sur FasoHack ! Activez votre compte via ce lien : ${link}`,
    });
  }
}
