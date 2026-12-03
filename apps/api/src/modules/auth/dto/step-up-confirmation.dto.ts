import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class StepUpConfirmationDto {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  currentPassword?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Le code 2FA doit contenir exactement 6 chiffres.' })
  totpCode?: string;
}
