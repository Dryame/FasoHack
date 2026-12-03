import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { CreateAnnouncementDto } from './dto/announcement.dto';
import { RealtimeService } from './realtime.service';

@Controller('hackathons/:hackathonId')
export class RealtimeController {
  constructor(private readonly realtimeService: RealtimeService) {}

  @Get('live-summary')
  getOrganizerLiveSummary(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.realtimeService.getOrganizerLiveSummary(req.user.sub, req.user.role, hackathonId);
  }

  @Get('participant-live')
  getParticipantLiveStatus(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.realtimeService.getParticipantLiveStatus(req.user.sub, hackathonId);
  }

  @Post('announcements')
  publishAnnouncement(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: CreateAnnouncementDto,
  ) {
    return this.realtimeService.publishAnnouncement(req.user.sub, hackathonId, dto, req.ip);
  }
}
