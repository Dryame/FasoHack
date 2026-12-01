import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTeamDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class UpdateTeamDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class TransferOwnershipDto {
  @IsUUID()
  newOwnerUserId!: string;
}

export class UpdateTeamMemberPermissionsDto {
  @IsOptional()
  @IsBoolean()
  promoteToAdmin?: boolean;

  @IsArray()
  @IsString({ each: true })
  permissionCodes!: string[];
}

export class CreateInvitationDto {
  @IsInt()
  @Min(1)
  @Max(50)
  maxUses!: number;

  @IsDateString()
  expiresAt!: string;
}
