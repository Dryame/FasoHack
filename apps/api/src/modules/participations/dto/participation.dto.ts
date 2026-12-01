import { ParticipationStatus, ProfileType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterTeamDto {
  @IsUUID()
  teamId!: string;
}

export class RegisterSoloDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  teamName?: string;
}

export class DecideParticipationDto {
  @IsBoolean()
  accept!: boolean;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  profileProofUrl?: string;
}

export class ValidateProfileDto {
  @IsBoolean()
  approved!: boolean;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  profileProofUrl?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason?: string;
}

export class DisqualifyParticipationDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class CheckInParticipantDto {
  @IsUUID()
  userId!: string;
}

export class ListParticipantsQueryDto {
  @IsOptional()
  @IsEnum(ParticipationStatus)
  status?: ParticipationStatus;

  @IsOptional()
  @IsEnum(ProfileType)
  profileType?: ProfileType;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
