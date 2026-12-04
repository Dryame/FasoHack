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
import { GlobalRole } from '@prisma/client';
import { Public, RequireGlobalRoles } from '../../common/decorators/auth.decorators';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import {
  AddOrganizationMemberDto,
  CreateOrganizationDto,
  UpdateOrganizationDto,
  UpdateOrganizationMemberPermissionsDto,
} from './dto/organization.dto';
import { OrganizationsService } from './organizations.service';

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @RequireGlobalRoles(GlobalRole.CLIENT_ADMIN)
  @Post()
  create(@Req() req: RequestWithUser, @Body() dto: CreateOrganizationDto) {
    return this.organizationsService.create(req.user.sub, dto, req.ip);
  }

  @Get('mine')
  findMine(@Req() req: RequestWithUser) {
    return this.organizationsService.findMine(req.user.sub);
  }

  @Public()
  @Get(':slug')
  findPublic(@Param('slug') slug: string) {
    return this.organizationsService.findPublicBySlug(slug);
  }

  @Patch(':id')
  update(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrganizationDto,
  ) {
    return this.organizationsService.update(req.user.sub, id, dto, req.ip);
  }

  @Get(':id/members')
  listMembers(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.organizationsService.listMembers(req.user.sub, id);
  }

  @Post(':id/members')
  addMember(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddOrganizationMemberDto,
  ) {
    return this.organizationsService.addMember(req.user.sub, id, dto, req.ip);
  }

  @Patch(':id/members/:memberId/permissions')
  updateMemberPermissions(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateOrganizationMemberPermissionsDto,
  ) {
    return this.organizationsService.updateMemberPermissions(req.user.sub, id, memberId, dto, req.ip);
  }

  @Delete(':id/members/:memberId')
  removeMember(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.organizationsService.removeMember(req.user.sub, id, memberId, req.ip);
  }

  @Get(':id/dashboard')
  getDashboard(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.organizationsService.getDashboardStats(req.user.sub, id);
  }

  @Get(':id/audit')
  getAuditLogs(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.organizationsService.getAuditLogs(req.user.sub, req.user.role, id);
  }
}
