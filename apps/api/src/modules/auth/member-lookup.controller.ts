import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { LookupMemberDto } from './dto/lookup-member.dto';
import { MemberLookupService } from './member-lookup.service';

@Controller('auth/users')
export class MemberLookupController {
  constructor(private readonly memberLookupService: MemberLookupService) {}

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  lookupByEmail(@Req() req: RequestWithUser, @Body() dto: LookupMemberDto) {
    return this.memberLookupService.lookupByEmail(req.user.sub, req.user.role, dto.email);
  }
}
