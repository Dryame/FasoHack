import { GlobalRole, LanguageCode, ProfileType } from '@prisma/client';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @IsEmail({}, { message: "L'adresse e-mail est invalide" })
  @IsNotEmpty()
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères' })
  @MaxLength(128)
  password!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  firstName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  lastName!: string;

  @IsEnum(ProfileType, { message: 'Le type de profil est invalide' })
  profileType!: ProfileType;

  @IsIn([GlobalRole.USER, GlobalRole.CLIENT_ADMIN], { message: 'Le rôle global est invalide' })
  globalRole!: GlobalRole;

  @IsOptional()
  @IsEnum(LanguageCode, { message: 'Langue supportée : FR ou EN' })
  preferredLanguage?: LanguageCode;

  @IsBoolean()
  @Equals(true, { message: "Vous devez accepter les conditions d'utilisation" })
  termsAccepted!: boolean;

  @IsBoolean()
  @Equals(true, { message: 'Vous devez accepter le traitement de vos données personnelles' })
  privacyAccepted!: boolean;
}
