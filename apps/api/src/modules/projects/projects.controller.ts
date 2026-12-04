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
import { ContentModerationDto } from '../../common/dto/moderation.dto';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import {
  CreateSubmissionDto,
  RequestFileUploadDto,
  UpdateProjectVisibilityDto,
  UpsertProjectDto,
} from './dto/project.dto';
import { ProjectsService } from './projects.service';

@Controller()
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Put('participations/:participationId/project')
  upsertProject(
    @Req() req: RequestWithUser,
    @Param('participationId', ParseUUIDPipe) participationId: string,
    @Body() dto: UpsertProjectDto,
  ) {
    return this.projectsService.upsertProject(
      req.user.sub,
      req.user.role,
      participationId,
      dto,
      req.ip,
    );
  }

  @Get('projects/:projectId')
  getProject(
    @Req() req: RequestWithUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.projectsService.getProjectById(req.user.sub, req.user.role, projectId);
  }

  @Patch('projects/:projectId/visibility')
  updateVisibility(
    @Req() req: RequestWithUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: UpdateProjectVisibilityDto,
  ) {
    return this.projectsService.updateVisibility(
      req.user.sub,
      req.user.role,
      projectId,
      dto,
      req.ip,
    );
  }

  @Post('projects/:projectId/submissions')
  createSubmission(
    @Req() req: RequestWithUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateSubmissionDto,
  ) {
    return this.projectsService.createSubmission(
      req.user.sub,
      req.user.role,
      projectId,
      dto,
      req.ip,
    );
  }

  @Post('submissions/:submissionId/files/upload-url')
  requestFileUpload(
    @Req() req: RequestWithUser,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @Body() dto: RequestFileUploadDto,
  ) {
    return this.projectsService.requestFileUploadUrl(
      req.user.sub,
      req.user.role,
      submissionId,
      dto,
    );
  }

  @Post('submission-files/:fileId/confirm')
  confirmFileUpload(
    @Req() req: RequestWithUser,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    return this.projectsService.confirmFileUpload(req.user.sub, req.user.role, fileId, req.ip);
  }

  @Public()
  @Get('submission-files/:fileId/download-url')
  getFileDownloadUrl(
    @Req() req: Partial<RequestWithUser>,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    const userId = req.user?.sub ?? null;
    const role = req.user?.role ?? 'ANONYMOUS';
    return this.projectsService.getFileDownloadUrl(userId, role, fileId);
  }

  @Public()
  @Get('public/hackathons/:hackathonId/projects')
  listPublicProjects(@Param('hackathonId', ParseUUIDPipe) hackathonId: string) {
    return this.projectsService.listPublicHackathonProjects(hackathonId);
  }

  @Public()
  @Get('public/projects/:projectId')
  getPublicProject(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.projectsService.getPublicProject(projectId);
  }

  @Get('hackathons/:hackathonId/projects')
  listOrganizerProjects(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.projectsService.listOrganizerHackathonProjects(
      req.user.sub,
      req.user.role,
      hackathonId,
    );
  }

  @Patch('hackathons/:hackathonId/projects/:projectId/moderation')
  moderateProject(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: ContentModerationDto,
  ) {
    return this.projectsService.setProjectModeration(
      req.user.sub,
      req.user.role,
      hackathonId,
      projectId,
      dto.isHidden,
      dto.reason,
      req.ip,
    );
  }

  @RequireGlobalRoles(GlobalRole.SUPER_ADMIN)
  @Get('admin/moderation/projects-metadata')
  getModerationMetadata(@Query('hackathonId') hackathonId?: string) {
    return this.projectsService.getModerationMetadata(hackathonId);
  }
}
