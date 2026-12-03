import { JuryAssignmentMode, LanguageCode } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CriterionTranslationInputDto {
  @IsEnum(LanguageCode)
  language!: LanguageCode;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}

export class CriterionInputDto {
  @IsInt()
  @Min(1)
  @Max(100)
  weightPercent!: number;

  @IsInt()
  @Min(1)
  @Max(100)
  tieBreakerOrder!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CriterionTranslationInputDto)
  translations!: CriterionTranslationInputDto[];
}

export class UpsertEvaluationConfigDto {
  @IsInt()
  @Min(1)
  @Max(20)
  juryQuorum!: number;

  @IsEnum(JuryAssignmentMode)
  juryAssignmentMode!: JuryAssignmentMode;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CriterionInputDto)
  criteria!: CriterionInputDto[];
}

export class PrizeTranslationInputDto {
  @IsEnum(LanguageCode)
  language!: LanguageCode;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reward?: string;
}

export class PrizeInputDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  rankMin?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  rankMax?: number;

  @IsBoolean()
  isSpecial!: boolean;

  @IsInt()
  @Min(1)
  @Max(50)
  maxWinners!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrizeTranslationInputDto)
  translations!: PrizeTranslationInputDto[];
}

export class UpsertPrizesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrizeInputDto)
  prizes!: PrizeInputDto[];
}

export class AssignJuryDto {
  @IsUUID()
  juryMemberId!: string;

  @IsUUID()
  participationId!: string;
}

export class SubmitScoreDto {
  @IsUUID()
  criterionId!: string;

  @IsInt()
  @Min(0)
  @Max(10)
  score!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;

  @IsBoolean()
  finalize!: boolean;
}

export class AssignSpecialLaureateDto {
  @IsUUID()
  prizeId!: string;

  @IsUUID()
  participationId!: string;
}

export class PublishResultsDto {
  @IsBoolean()
  confirmPublication!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  currentPassword?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  totpCode?: string;
}
