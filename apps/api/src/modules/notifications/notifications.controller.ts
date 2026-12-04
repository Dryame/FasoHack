import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { NotificationChannelType } from '@prisma/client';
import { Public } from '../../common/decorators/auth.decorators';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import {
  RegisterChannelDto,
  UpdateProfileDto,
  UpsertOpportunityAlertDto,
  UpsertPreferenceDto,
  VerifyChannelDto,
} from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

@Controller()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('profile/me')
  getMyProfile(@Req() req: RequestWithUser) {
    return this.notificationsService.getMyProfile(req.user.sub);
  }

  @Patch('profile/me')
  updateMyProfile(@Req() req: RequestWithUser, @Body() dto: UpdateProfileDto) {
    return this.notificationsService.updateMyProfile(req.user.sub, dto);
  }

  @Get('profile/me/history')
  getMyHistory(@Req() req: RequestWithUser) {
    return this.notificationsService.getMyParticipationHistory(req.user.sub);
  }

  @Get('notifications/channels')
  listChannelsAndPreferences(@Req() req: RequestWithUser) {
    return this.notificationsService.listMyChannelsAndPreferences(req.user.sub);
  }

  @Post('notifications/channels')
  registerChannel(@Req() req: RequestWithUser, @Body() dto: RegisterChannelDto) {
    return this.notificationsService.registerChannel(req.user.sub, dto);
  }

  @Post('notifications/channels/verify')
  verifyChannel(@Req() req: RequestWithUser, @Body() dto: VerifyChannelDto) {
    return this.notificationsService.verifyChannel(req.user.sub, dto, req.ip);
  }

  @Delete('notifications/channels/:channel/consent')
  revokeConsent(
    @Req() req: RequestWithUser,
    @Param('channel', new ParseEnumPipe(NotificationChannelType)) channel: NotificationChannelType,
  ) {
    return this.notificationsService.revokeChannelConsent(req.user.sub, channel);
  }

  @Put('notifications/preferences')
  upsertPreference(@Req() req: RequestWithUser, @Body() dto: UpsertPreferenceDto) {
    return this.notificationsService.upsertPreference(req.user.sub, dto);
  }

  @Put('notifications/opportunities')
  upsertOpportunityAlert(@Req() req: RequestWithUser, @Body() dto: UpsertOpportunityAlertDto) {
    return this.notificationsService.upsertOpportunityAlert(req.user.sub, dto);
  }

  @Get('notifications/inbox')
  listInbox(@Req() req: RequestWithUser) {
    return this.notificationsService.listInbox(req.user.sub);
  }

  @Patch('notifications/:id/read')
  markAsRead(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.notificationsService.markAsRead(req.user.sub, id);
  }

  @Public()
  @Get('notifications/unsubscribe')
  unsubscribeViaGet(
    @Query('uid', ParseUUIDPipe) uid: string,
    @Query('eventType') eventType: string,
    @Query('channel', new ParseEnumPipe(NotificationChannelType)) channel: NotificationChannelType,
    @Query('sig') sig: string,
    @Req() req: { ip?: string },
  ) {
    return this.notificationsService.unsubscribeOneClick(uid, eventType, channel, sig, req.ip);
  }

  @Public()
  @Post('notifications/unsubscribe')
  unsubscribeViaPost(
    @Query('uid', ParseUUIDPipe) uid: string,
    @Query('eventType') eventType: string,
    @Query('channel', new ParseEnumPipe(NotificationChannelType)) channel: NotificationChannelType,
    @Query('sig') sig: string,
    @Req() req: { ip?: string },
  ) {
    return this.notificationsService.unsubscribeOneClick(uid, eventType, channel, sig, req.ip);
  }
}
