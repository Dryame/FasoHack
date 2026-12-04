import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { HackathonStatus, LanguageCode, LocationMode, ProfileType } from '@prisma/client';
import { Public } from '../../common/decorators/auth.decorators';
import { ContentModerationDto } from '../../common/dto/moderation.dto';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import {
  AssignHackathonStaffDto,
  CancelHackathonDto,
  CreateAnnouncementDto,
  CreateHackathonDto,
  TransitionPhaseDto,
  UpdateEvaluationConfigDto,
  UpdateStep1Dto,
  UpdateStep2Dto,
  UpdateStep3Dto,
  UpdateStep4Dto,
} from './dto/hackathon.dto';
import { HackathonLifecycleService } from './hackathon-lifecycle.service';
import { HackathonStaffService } from './hackathon-staff.service';
import { HackathonsService } from './hackathons.service';

@Controller('hackathons')
export class HackathonsController {
  constructor(
    private readonly hackathonsService: HackathonsService,
    private readonly lifecycleService: HackathonLifecycleService,
    private readonly staffService: HackathonStaffService,
  ) {}

  @Public()
  @Get()
  findPublicList(
    @Query('status') status?: HackathonStatus,
    @Query('locationMode') locationMode?: LocationMode,
    @Query('profile') profile?: ProfileType,
    @Query('search') search?: string,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    const language = acceptLanguage?.toLowerCase().startsWith('en') ? LanguageCode.EN : LanguageCode.FR;
    return this.hackathonsService.findPublicList({ status, locationMode, profile, search, language });
  }

  @Public()
  @Get('directory')
  findPublicDirectory(
    @Query('status') status?: HackathonStatus,
    @Query('locationMode') locationMode?: LocationMode,
    @Query('profile') profile?: ProfileType,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    const language = acceptLanguage?.toLowerCase().startsWith('en') ? LanguageCode.EN : LanguageCode.FR;
    const parsedPage = page ? Number.parseInt(page, 10) : undefined;
    const parsedLimit = limit ? Number.parseInt(limit, 10) : undefined;
    return this.hackathonsService.findPublicDirectory({
      status,
      locationMode,
      profile,
      search,
      language,
      page: Number.isFinite(parsedPage) ? parsedPage : undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }

  @Get('mine')
  findMine(@Req() req: RequestWithUser) {
    return this.hackathonsService.findMyHackathons(req.user.sub);
  }

  @Get('manage/:id')
  findForManagement(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.hackathonsService.findForManagement(req.user.sub, id);
  }

  @Public()
  @Get(':slug')
  findPublicBySlug(@Param('slug') slug: string, @Headers('accept-language') acceptLanguage?: string) {
    const language = acceptLanguage?.toLowerCase().startsWith('en') ? LanguageCode.EN : LanguageCode.FR;
    return this.hackathonsService.findPublicBySlug(slug, language);
  }

  @Post()
  create(@Req() req: RequestWithUser, @Body() dto: CreateHackathonDto) {
    return this.hackathonsService.create(req.user.sub, dto, req.ip);
  }

  @Post(':id/duplicate')
  duplicate(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.hackathonsService.duplicate(req.user.sub, id, req.ip);
  }

  @Patch(':id/steps/1')
  updateStep1(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStep1Dto) {
    return this.hackathonsService.updateStep1(req.user.sub, id, dto);
  }

  @Patch(':id/steps/2')
  updateStep2(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStep2Dto) {
    return this.hackathonsService.updateStep2(req.user.sub, id, dto, req.ip);
  }

  @Patch(':id/steps/3')
  updateStep3(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStep3Dto) {
    return this.hackathonsService.updateStep3(req.user.sub, id, dto, req.ip);
  }

  @Patch(':id/steps/4')
  updateStep4(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStep4Dto) {
    return this.hackathonsService.updateStep4(req.user.sub, id, dto);
  }

  @Put(':id/staff')
  assignStaff(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignHackathonStaffDto,
  ) {
    return this.staffService.assignStaff(req.user.sub, id, dto, req.ip);
  }

  @Delete(':id/staff/:memberId')
  removeStaff(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.staffService.removeStaff(req.user.sub, id, memberId, req.ip);
  }

  @Put(':id/evaluation-config')
  updateEvaluationConfig(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEvaluationConfigDto,
  ) {
    return this.staffService.updateEvaluationConfig(req.user.sub, id, dto, req.ip);
  }

  @Post(':id/publish')
  publish(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycleService.publish(req.user.sub, id, req.ip);
  }

  @Post(':id/phase')
  transitionPhase(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionPhaseDto,
  ) {
    return this.lifecycleService.transitionPhase(req.user.sub, id, dto.targetStatus, req.ip);
  }

  @Post(':id/cancel')
  cancel(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelHackathonDto) {
    return this.lifecycleService.cancel(req.user.sub, id, dto.reason, req.ip);
  }

  @Post(':id/archive')
  archive(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycleService.archive(req.user.sub, id, req.ip);
  }

  @Delete(':id')
  deleteDraft(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycleService.deleteDraft(req.user.sub, id, req.ip);
  }

  @Get(':id/announcements')
  listOrganizerAnnouncements(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.lifecycleService.listOrganizerAnnouncements(req.user.sub, id);
  }

  @Post(':id/announcements')
  publishAnnouncement(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAnnouncementDto,
  ) {
    return this.lifecycleService.publishAnnouncement(req.user.sub, id, dto);
  }

  @Patch(':id/announcements/:announcementId/moderation')
  moderateAnnouncement(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('announcementId', ParseUUIDPipe) announcementId: string,
    @Body() dto: ContentModerationDto,
  ) {
    return this.lifecycleService.setAnnouncementModeration(
      req.user.sub,
      id,
      announcementId,
      dto.isHidden,
      dto.reason,
      req.ip,
    );
  }
}
