import { IsEmail } from 'class-validator';

export class LookupMemberDto {
  @IsEmail()
  email!: string;
}
