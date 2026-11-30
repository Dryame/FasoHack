import { IsEmail, IsNotEmpty, IsString, MinLength, IsIn, IsEnum } from 'class-validator';
import { GlobalRole, ProfileType } from '@prisma/client';

export class RegisterDto {
  @IsEmail({}, { message: "L'adresse e-mail est invalide" })
  @IsNotEmpty()
  email: string;

  @IsString()
  @MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères' })
  password: string;

  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsNotEmpty()
  lastName: string;

  @IsEnum(ProfileType, { message: 'Le type de profil est invalide' })
  profileType: ProfileType;

  @IsIn([GlobalRole.USER, GlobalRole.CLIENT_ADMIN], { message: 'Le rôle global est invalide' })
  globalRole: GlobalRole;
}
