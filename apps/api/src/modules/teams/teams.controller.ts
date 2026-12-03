import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Public } from '../../common/decorators/auth.decorators';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import {
  CreateInvitationDto,
  CreateTeamDto,
  TransferOwnershipDto,
  UpdateTeamDto,
  UpdateTeamMemberPermissionsDto,
} from './dto/team.dto';
import { StepUpAuthService } from '../../shared/security/step-up-auth.service';
import { StepUpConfirmationDto } from '../auth/dto/step-up-confirmation.dto';
import { InvitationsService } from './invitations.service';
import { TeamsService } from './teams.service';

@Controller()
export class TeamsController {
  constructor(
    private readonly teamsService: TeamsService,
    private readonly invitationsService: InvitationsService,
    private readonly stepUpAuth: StepUpAuthService,
  ) {}

  @Post('teams')
  create(@Req() req: RequestWithUser, @Body() dto: CreateTeamDto) {
    return this.teamsService.create(req.user.sub, req.user.role, dto, req.ip);
  }

  @Get('teams/me')
  findMyTeams(@Req() req: RequestWithUser) {
    return this.teamsService.findMyTeams(req.user.sub);
  }

  @Get('teams/:id')
  findById(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.teamsService.findById(req.user.sub, id);
  }

  @Patch('teams/:id')
  update(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTeamDto) {
    return this.teamsService.update(req.user.sub, id, dto);
  }

  @Delete('teams/:id')
  async remove(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StepUpConfirmationDto,
  ) {
    await this.stepUpAuth.assertConfirmed(req.user.sub, dto);
    return this.teamsService.softDelete(req.user.sub, id, req.ip);
  }

  @Post('teams/:id/transfer-owner')
  transferOwnership(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferOwnershipDto,
  ) {
    return this.teamsService.transferOwnership(req.user.sub, id, dto, req.ip);
  }

  @Patch('teams/:id/members/:memberId/permissions')
  updateMemberPermissions(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateTeamMemberPermissionsDto,
  ) {
    return this.teamsService.updateMemberPermissions(req.user.sub, id, memberId, dto, req.ip);
  }

  @Post('teams/:id/leave')
  leaveTeam(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.teamsService.leaveOrRemoveMember(req.user.sub, id, req.user.sub, req.ip);
  }

  @Delete('teams/:id/members/:userId')
  removeMember(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
  ) {
    return this.teamsService.leaveOrRemoveMember(req.user.sub, id, targetUserId, req.ip);
  }

  @Post('teams/:id/invitations')
  createInvitation(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.invitationsService.createInvitation(req.user.sub, id, dto);
  }

  @Get('teams/:id/invitations')
  listInvitations(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.invitationsService.listTeamInvitations(req.user.sub, id);
  }

  @Delete('teams/:id/invitations/:invitationId')
  revokeInvitation(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
  ) {
    return this.invitationsService.revokeInvitation(req.user.sub, id, invitationId);
  }

  @Public()
  @Get('invitations/:token')
  previewInvitation(@Param('token') token: string) {
    return this.invitationsService.preview(token);
  }

  @Post('invitations/:token/accept')
  acceptInvitation(@Req() req: RequestWithUser, @Param('token') token: string) {
    return this.invitationsService.accept(req.user.sub, req.user.role, token, req.ip);
  }
}
