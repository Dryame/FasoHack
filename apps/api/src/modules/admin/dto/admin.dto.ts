import { ContentReportStatus, LanguageCode } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class SuspensionDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class MaintenanceModeDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  messageFr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  messageEn?: string;
}

export class PlatformBoundsDto {
  @IsInt()
  @Min(1)
  @Max(20)
  maxFilesPerSubmission!: number;

  @IsInt()
  @Min(1)
  @Max(100)
  maxFileSizeMb!: number;

  @IsArray()
  @IsString({ each: true })
  allowedFileFormats!: string[];

  @IsArray()
  @IsEnum(LanguageCode, { each: true })
  activeLanguages!: LanguageCode[];
}

export class CreateContentReportDto {
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  targetType!: string;

  @IsUUID()
  targetId!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

export class HandleContentReportDto {
  @IsEnum(ContentReportStatus)
  status!: ContentReportStatus;

  @IsOptional()
  @IsBoolean()
  hidePublicTarget?: boolean;
}

export class SubmitFeedbackDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  category!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  message!: string;
}

export class AuditLogsQueryDto {
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  targetType?: string;
}

export class RecordUxTelemetryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  path!: string;

  @IsInt()
  @Min(0)
  @Max(120000)
  loadMs!: number;

  @IsString()
  @MinLength(4)
  @MaxLength(16)
  deviceType!: 'MOBILE' | 'DESKTOP';
}

export class HandleFeedbackDto {
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  status!: 'NEW' | 'REVIEWED' | 'RESOLVED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  adminNote?: string;
}

export class RecordBackupStatusDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  artifactName!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(128)
  checksumSha256!: string;

  @IsBoolean()
  verifiedRestore!: boolean;
}
