import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { CreateSupportRequestDto, ResolveSupportRequestDto } from './dto/support.dto';
import { SupportService } from './support.service';

@Controller('hackathons/:hackathonId')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('participations/:participationId/support')
  createRequest(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('participationId', ParseUUIDPipe) participationId: string,
    @Body() dto: CreateSupportRequestDto,
  ) {
    return this.supportService.createRequest(req.user.sub, hackathonId, participationId, dto);
  }

  @Get('support')
  listRequests(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.supportService.listRequests(req.user.sub, hackathonId);
  }

  @Post('support/:requestId/claim')
  claimRequest(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.supportService.claimRequest(req.user.sub, hackathonId, requestId);
  }

  @Post('support/:requestId/resolve')
  resolveRequest(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: ResolveSupportRequestDto,
  ) {
    return this.supportService.resolveRequest(req.user.sub, hackathonId, requestId, dto);
  }

  @Post('support/:requestId/cancel')
  cancelRequest(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.supportService.cancelRequest(req.user.sub, hackathonId, requestId);
  }
}
