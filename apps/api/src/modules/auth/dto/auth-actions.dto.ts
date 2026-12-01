import { IsEmail, IsNotEmpty, IsString, Length, MaxLength, MinLength } from 'class-validator';

export class VerifyEmailDto {
  @IsString()
  @IsNotEmpty()
  token!: string;
}

export class ResendVerificationDto {
  @IsEmail({}, { message: "L'adresse e-mail est invalide" })
  @IsNotEmpty()
  email!: string;
}

export class TwoFactorCodeDto {
  @IsString()
  @IsNotEmpty()
  @Length(6, 16, { message: 'Le code doit contenir entre 6 et 16 caractères' })
  code!: string;
}

export class ForgotPasswordDto {
  @IsEmail({}, { message: "L'adresse e-mail est invalide" })
  @IsNotEmpty()
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères' })
  @MaxLength(128)
  newPassword!: string;
}
