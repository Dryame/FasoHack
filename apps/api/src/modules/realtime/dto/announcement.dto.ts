import { AnnouncementTarget, LanguageCode } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AnnouncementTranslationInputDto {
  @IsEnum(LanguageCode)
  language!: LanguageCode;

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(5000)
  content!: string;
}

export class CreateAnnouncementDto {
  @IsEnum(AnnouncementTarget)
  target!: AnnouncementTarget;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AnnouncementTranslationInputDto)
  translations!: AnnouncementTranslationInputDto[];
}
