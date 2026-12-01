import {
  LanguageCode,
  LocationMode,
  NotificationChannelType,
  ProfileType,
} from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  lastName?: string;

  @IsOptional()
  @IsEnum(ProfileType)
  profileType?: ProfileType;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  institution?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  avatarUrl?: string;

  @IsOptional()
  @IsEnum(LanguageCode)
  preferredLanguage?: LanguageCode;

  @IsOptional()
  @IsBoolean()
  isPubliclyVisible?: boolean;
}

export class RegisterChannelDto {
  @IsEnum(NotificationChannelType)
  channel!: NotificationChannelType;

  @IsString()
  @MinLength(5)
  @MaxLength(150)
  identifier!: string;
}

export class VerifyChannelDto {
  @IsEnum(NotificationChannelType)
  channel!: NotificationChannelType;

  @IsString()
  @Length(6, 12)
  code!: string;

  @IsBoolean()
  consentAccepted!: boolean;
}

export class UpsertPreferenceDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  eventType!: string;

  @IsEnum(NotificationChannelType)
  channel!: NotificationChannelType;

  @IsBoolean()
  enabled!: boolean;
}

export class UpsertOpportunityAlertDto {
  @IsArray()
  @IsString({ each: true })
  themes!: string[];

  @IsArray()
  @IsString({ each: true })
  cities!: string[];

  @IsArray()
  @IsEnum(ProfileType, { each: true })
  allowedProfiles!: ProfileType[];

  @IsArray()
  @IsEnum(LocationMode, { each: true })
  locationModes!: LocationMode[];

  @IsBoolean()
  isActive!: boolean;
}
