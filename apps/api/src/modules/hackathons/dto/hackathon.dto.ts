import {
  AnnouncementTarget,
  HackathonMemberRole,
  HackathonStatus,
  JuryAssignmentMode,
  LanguageCode,
  LocationMode,
  ProfileType,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class HackathonTranslationInputDto {
  @IsEnum(LanguageCode)
  language!: LanguageCode;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  theme!: string;

  @IsString()
  @IsNotEmpty()
  description!: string;

  @IsOptional()
  @IsString()
  rules?: string;

  @IsOptional()
  @IsString()
  faq?: string;
}

export class CreateHackathonDto {
  @IsUUID()
  organizationId!: string;

  @IsEnum(LanguageCode)
  primaryLanguage!: LanguageCode;

  @IsEnum(LocationMode)
  locationMode!: LocationMode;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  @IsOptional()
  @IsUrl()
  bannerUrl?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => HackathonTranslationInputDto)
  translations!: HackathonTranslationInputDto[];
}

export class UpdateStep1Dto {
  @IsOptional()
  @IsEnum(LanguageCode)
  primaryLanguage?: LanguageCode;

  @IsOptional()
  @IsEnum(LocationMode)
  locationMode?: LocationMode;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  @IsOptional()
  @IsUrl()
  bannerUrl?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => HackathonTranslationInputDto)
  translations?: HackathonTranslationInputDto[];
}

export class UpdateStep2Dto {
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(ProfileType, { each: true })
  allowedProfiles!: ProfileType[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  teamSizeMin?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  teamSizeMax?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5000)
  maxTeams?: number | null;
}

export class UpdateStep3Dto {
  @IsDateString()
  registrationOpensAt!: string;

  @IsDateString()
  registrationClosesAt!: string;

  @IsDateString()
  startsAt!: string;

  @IsDateString()
  submissionDeadline!: string;

  @IsDateString()
  endsAt!: string;

  @IsDateString()
  evaluationStartsAt!: string;

  @IsDateString()
  evaluationEndsAt!: string;
}

export class HackathonRulesTranslationDto {
  @IsEnum(LanguageCode)
  language!: LanguageCode;

  @IsString()
  @IsNotEmpty()
  rules!: string;

  @IsOptional()
  @IsString()
  faq?: string;
}

export class UpdateStep4Dto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => HackathonRulesTranslationDto)
  translations!: HackathonRulesTranslationDto[];
}

export class AssignHackathonStaffDto {
  @IsUUID()
  userId!: string;

  @IsEnum(HackathonMemberRole)
  role!: HackathonMemberRole;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionCodes?: string[];
}

export class CriterionTranslationDto {
  @IsEnum(LanguageCode)
  language!: LanguageCode;

  @IsString()
  @IsNotEmpty()
  label!: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class EvaluationCriterionInputDto {
  @IsInt()
  @Min(1)
  @Max(100)
  weightPercent!: number;

  @IsInt()
  @Min(1)
  tieBreakerOrder!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CriterionTranslationDto)
  translations!: CriterionTranslationDto[];
}

export class UpdateEvaluationConfigDto {
  @IsInt()
  @Min(1)
  @Max(20)
  juryQuorum!: number;

  @IsEnum(JuryAssignmentMode)
  juryAssignmentMode!: JuryAssignmentMode;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => EvaluationCriterionInputDto)
  criteria!: EvaluationCriterionInputDto[];
}

export class TransitionPhaseDto {
  @IsEnum(HackathonStatus)
  targetStatus!: HackathonStatus;
}

export class CancelHackathonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string;
}

export class AnnouncementTranslationDto {
  @IsEnum(LanguageCode)
  language!: LanguageCode;

  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  title!: string;

  @IsString()
  @IsNotEmpty()
  content!: string;
}

export class CreateAnnouncementDto {
  @IsEnum(AnnouncementTarget)
  target!: AnnouncementTarget;

  @IsBoolean()
  isPinned!: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AnnouncementTranslationDto)
  translations!: AnnouncementTranslationDto[];
}
