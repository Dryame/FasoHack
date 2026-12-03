import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MemberLookupController } from './member-lookup.controller';
import { MemberLookupService } from './member-lookup.service';
import { PasswordResetService } from './password-reset.service';
import { SessionService } from './session.service';
import { TwoFactorService } from './two-factor.service';

@Module({
  imports: [JwtModule.register({ global: true })],
  controllers: [AuthController, MemberLookupController],
  providers: [AuthService, TwoFactorService, SessionService, PasswordResetService, MemberLookupService],
  exports: [AuthService, SessionService],
})
export class AuthModule {}
