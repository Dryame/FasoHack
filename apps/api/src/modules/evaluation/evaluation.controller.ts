import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import {
  AssignJuryDto,
  AssignSpecialLaureateDto,
  PublishResultsDto,
  SubmitScoreDto,
  UpsertEvaluationConfigDto,
  UpsertPrizesDto,
} from './dto/evaluation.dto';
import { StepUpAuthService } from '../../shared/security/step-up-auth.service';
import { EvaluationService } from './evaluation.service';

@Controller()
export class EvaluationController {
  constructor(
    private readonly evaluationService: EvaluationService,
    private readonly stepUpAuth: StepUpAuthService,
  ) {}

  @Put('hackathons/:hackathonId/evaluation/config')
  upsertConfig(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: UpsertEvaluationConfigDto,
  ) {
    return this.evaluationService.upsertConfig(req.user.sub, hackathonId, dto, req.ip);
  }

  @Put('hackathons/:hackathonId/prizes')
  upsertPrizes(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: UpsertPrizesDto,
  ) {
    return this.evaluationService.upsertPrizes(req.user.sub, hackathonId, dto, req.ip);
  }

  @Post('hackathons/:hackathonId/jury/assignments')
  assignJury(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: AssignJuryDto,
  ) {
    return this.evaluationService.assignJury(req.user.sub, hackathonId, dto, req.ip);
  }

  @Get('hackathons/:hackathonId/jury/submissions')
  getJurySubmissions(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.evaluationService.getJurySubmissions(req.user.sub, req.user.role, hackathonId);
  }

  @Post('hackathons/:hackathonId/submissions/:submissionId/scores')
  submitScore(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @Body() dto: SubmitScoreDto,
  ) {
    return this.evaluationService.submitScore(
      req.user.sub,
      req.user.role,
      hackathonId,
      submissionId,
      dto,
      req.ip,
    );
  }

  @Post('hackathons/:hackathonId/evaluation/remind-jury')
  remindJury(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.evaluationService.remindOverdueJuries(
      req.user.sub,
      req.user.role,
      hackathonId,
      req.ip,
    );
  }

  @Get('hackathons/:hackathonId/evaluation/progress')
  getProgress(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.evaluationService.getEvaluationProgress(req.user.sub, req.user.role, hackathonId);
  }

  @Get('hackathons/:hackathonId/evaluation/ranking-preview')
  getRankingPreview(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.evaluationService.getOrganizerRankingPreview(
      req.user.sub,
      req.user.role,
      hackathonId,
    );
  }

  @Post('hackathons/:hackathonId/evaluation/close')
  closeEvaluation(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.evaluationService.closeEvaluation(
      req.user.sub,
      req.user.role,
      hackathonId,
      req.ip,
    );
  }

  @Post('hackathons/:hackathonId/laureates/special')
  assignSpecialLaureate(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: AssignSpecialLaureateDto,
  ) {
    return this.evaluationService.assignSpecialLaureate(req.user.sub, hackathonId, dto, req.ip);
  }

  @Post('hackathons/:hackathonId/results/publish')
  async publishResults(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: PublishResultsDto,
  ) {
    await this.stepUpAuth.assertConfirmed(req.user.sub, dto);
    return this.evaluationService.publishResults(
      req.user.sub,
      req.user.role,
      hackathonId,
      dto,
      req.ip,
    );
  }

  @Post('hackathons/:hackathonId/results/publish-details')
  async publishDetailedScores(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Body() dto: PublishResultsDto,
  ) {
    await this.stepUpAuth.assertConfirmed(req.user.sub, dto);
    return this.evaluationService.publishDetailedScores(req.user.sub, hackathonId, dto, req.ip);
  }

  @Get('hackathons/:hackathonId/participations/:participationId/scores')
  getMyTeamScores(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Param('participationId', ParseUUIDPipe) participationId: string,
  ) {
    return this.evaluationService.getMyTeamScores(req.user.sub, hackathonId, participationId);
  }

  @Get('hackathons/:hackathonId/results/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="results.csv"')
  exportResultsCsv(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
  ) {
    return this.evaluationService.exportResultsCsv(req.user.sub, req.user.role, hackathonId);
  }

  @Get('hackathons/:hackathonId/results/export.pdf')
  async exportResultsPdf(
    @Req() req: RequestWithUser,
    @Param('hackathonId', ParseUUIDPipe) hackathonId: string,
    @Res() res: Response,
  ) {
    const buffer = await this.evaluationService.exportResultsPdf(
      req.user.sub,
      req.user.role,
      hackathonId,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="results.pdf"');
    res.send(buffer);
  }

  @Public()
  @Get('public/hackathons/:hackathonId/results')
  getPublicResults(@Param('hackathonId', ParseUUIDPipe) hackathonId: string) {
    return this.evaluationService.getPublicResults(hackathonId);
  }
}
