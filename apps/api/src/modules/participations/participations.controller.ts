import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import {
  CheckInParticipantDto,
  DecideParticipationDto,
  DisqualifyParticipationDto,
  ListParticipantsQueryDto,
  RegisterSoloDto,
  RegisterTeamDto,
  ValidateProfileDto,
} from './dto/participation.dto';
import { ParticipationsService } from './participations.service';

@Controller('hackathons/:hackathonId')
export class ParticipationsController {
  constructor(private readonly participationsService: ParticipationsService) {}

  @Get('eligibility/:teamId')
  checkEligibility(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('teamId', ParseUUIDPipe) teamId: string,
  ) {
    return this.participationsService.checkEligibility(
      req.user.sub,
      req.user.role,
      hackathonId,
      teamId,
    );
  }

  @Post('participations')
  registerTeam(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: RegisterTeamDto,
  ) {
    return this.participationsService.registerTeam(
      req.user.sub,
      req.user.role,
      hackathonId,
      dto.teamId,
      req.ip,
    );
  }

  @Post('participations/solo')
  registerSolo(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: RegisterSoloDto,
  ) {
    return this.participationsService.registerSolo(
      req.user.sub,
      req.user.role,
      hackathonId,
      dto,
      req.ip,
    );
  }

  @Get('participations')
  listParticipants(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Query() query: ListParticipantsQueryDto,
  ) {
    return this.participationsService.listParticipants(req.user.sub, hackathonId, query);
  }

  @Get('participations/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="participants.csv"')
  exportCsv(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Query() query: ListParticipantsQueryDto,
  ) {
    return this.participationsService.exportParticipantsCsv(req.user.sub, hackathonId, query);
  }

  @Post('participations/:participationId/decide')
  decideParticipation(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('participationId', ParseUUIDPipe) participationId: string,
    @Body() dto: DecideParticipationDto,
  ) {
    return this.participationsService.decideParticipation(
      req.user.sub,
      hackathonId,
      participationId,
      dto,
      req.ip,
    );
  }

  @Post('participations/:participationId/validate-profile')
  validateProfile(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('participationId', ParseUUIDPipe) participationId: string,
    @Body() dto: ValidateProfileDto,
  ) {
    return this.participationsService.validateProfile(
      req.user.sub,
      hackathonId,
      participationId,
      dto,
      req.ip,
    );
  }

  @Post('participations/:participationId/withdraw')
  withdraw(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('participationId', ParseUUIDPipe) participationId: string,
  ) {
    return this.participationsService.withdraw(
      req.user.sub,
      hackathonId,
      participationId,
      req.ip,
    );
  }

  @Post('participations/:participationId/disqualify')
  disqualify(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('participationId', ParseUUIDPipe) participationId: string,
    @Body() dto: DisqualifyParticipationDto,
  ) {
    return this.participationsService.disqualify(
      req.user.sub,
      hackathonId,
      participationId,
      dto,
      req.ip,
    );
  }

  @Post('checkins')
  checkIn(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: CheckInParticipantDto,
  ) {
    return this.participationsService.checkIn(req.user.sub, hackathonId, dto, req.ip);
  }
}
