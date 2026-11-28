import { IsEmail, IsNotEmpty, IsString, MinLength, IsIn } from 'class-validator';
import { GlobalRole } from '@prisma/client';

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

  @IsString()
  @IsNotEmpty()
  profileType: string;

  // On n'accepte que USER et CLIENT_ADMIN à l'inscription publique
  @IsIn([GlobalRole.USER, GlobalRole.CLIENT_ADMIN], { message: 'Le rôle global est invalide' })
  globalRole: GlobalRole;
}