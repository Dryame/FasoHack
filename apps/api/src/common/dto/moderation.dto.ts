import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class ContentModerationDto {
  @IsBoolean()
  isHidden!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
