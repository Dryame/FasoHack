import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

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

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Le mot de passe actuel est requis' })
  @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: 'Le nouveau mot de passe doit contenir au moins 8 caractères' })
  @MaxLength(128)
  newPassword!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Le code 2FA doit contenir exactement 6 chiffres.' })
  totpCode?: string;
}

export class ChangeEmailDto {
  @IsEmail({}, { message: "La nouvelle adresse e-mail est invalide" })
  @IsNotEmpty()
  newEmail!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  currentPassword?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Le code 2FA doit contenir exactement 6 chiffres.' })
  totpCode?: string;
}

export class VerifyEmailChangeDto {
  @IsString()
  @IsNotEmpty()
  token!: string;
}
