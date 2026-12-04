import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { GlobalRole } from '@prisma/client';
import { Public, RequireGlobalRoles } from '../../common/decorators/auth.decorators';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { AdminService } from './admin.service';
import {
  AuditLogsQueryDto,
  CreateContentReportDto,
  HandleContentReportDto,
  HandleFeedbackDto,
  MaintenanceModeDto,
  PlatformBoundsDto,
  RecordBackupStatusDto,
  RecordUxTelemetryDto,
  SubmitFeedbackDto,
  SuspensionDto,
} from './dto/admin.dto';

@Controller()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Public()
  @Get('public/platform-status')
  getPublicPlatformStatus() {
    return this.adminService.getPublicPlatformStatus();
  }

  @Public()
  @Post('telemetry/ux')
  recordUxTelemetry(@Body() dto: RecordUxTelemetryDto) {
    return this.adminService.recordUxTelemetry(dto);
  }

  @Post('feedback')
  submitFeedback(@Req() req: RequestWithUser, @Body() dto: SubmitFeedbackDto) {
    return this.adminService.submitFeedback(req.user.sub, dto, req.ip);
  }

  @Post('reports')
  createReport(@Req() req: RequestWithUser, @Body() dto: CreateContentReportDto) {
    return this.adminService.createContentReport(req.user.sub, dto);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Get('admin/metrics')
  getMetrics() {
    return this.adminService.getPlatformMetrics();
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Get('admin/feedbacks')
  listFeedbacks() {
    return this.adminService.listFeedbacks();
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Patch('admin/feedbacks/:id')
  handleFeedback(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HandleFeedbackDto,
  ) {
    return this.adminService.handleFeedback(req.user.sub, id, dto, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Get('admin/users')
  listUsers(@Query('search') search?: string) {
    return this.adminService.listUsers(search);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Post('admin/users/:id/force-password-reset')
  forceUserPasswordReset(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.adminService.forceUserPasswordReset(req.user.sub, id, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Get('admin/audit-logs')
  queryAuditLogs(@Query() query: AuditLogsQueryDto) {
    return this.adminService.queryAuditLogs(query);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Post('admin/organizations/:id/suspend')
  suspendOrganization(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspensionDto,
  ) {
    return this.adminService.suspendOrganization(req.user.sub, id, dto, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Post('admin/organizations/:id/unsuspend')
  unsuspendOrganization(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.unsuspendOrganization(req.user.sub, id, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Post('admin/hackathons/:id/suspend')
  suspendHackathon(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspensionDto,
  ) {
    return this.adminService.suspendHackathon(req.user.sub, id, dto, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Post('admin/hackathons/:id/unsuspend')
  unsuspendHackathon(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.unsuspendHackathon(req.user.sub, id, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Post('admin/users/:id/suspend')
  suspendUser(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspensionDto,
  ) {
    return this.adminService.suspendUser(req.user.sub, id, dto, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Post('admin/users/:id/unsuspend')
  unsuspendUser(@Req() req: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.unsuspendUser(req.user.sub, id, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Put('admin/settings/maintenance')
  setMaintenanceMode(@Req() req: RequestWithUser, @Body() dto: MaintenanceModeDto) {
    return this.adminService.setMaintenanceMode(req.user.sub, dto, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Put('admin/settings/bounds')
  updatePlatformBounds(@Req() req: RequestWithUser, @Body() dto: PlatformBoundsDto) {
    return this.adminService.updatePlatformBounds(req.user.sub, dto, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Post('admin/operations/backup-record')
  recordBackupStatus(@Req() req: RequestWithUser, @Body() dto: RecordBackupStatusDto) {
    return this.adminService.recordBackupStatus(req.user.sub, dto, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Post('admin/security/rotate-keys')
  rotateEncryptionKeys(@Req() req: RequestWithUser) {
    return this.adminService.rotateEncryptionKeys(req.user.sub, req.ip);
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Get('admin/reports')
  listReports() {
    return this.adminService.listContentReports();
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Patch('admin/reports/:id')
  handleReport(
    @Req() req: RequestWithUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HandleContentReportDto,
  ) {
    return this.adminService.handleContentReport(req.user.sub, id, dto, req.ip);
  }
}
