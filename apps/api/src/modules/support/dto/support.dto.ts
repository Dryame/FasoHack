import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateSupportRequestDto {
  @IsString()
  @MinLength(4)
  @MaxLength(150)
  subject!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  message!: string;
}

export class ResolveSupportRequestDto {
  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  resolutionNote!: string;
}
