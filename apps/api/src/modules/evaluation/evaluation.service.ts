import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  GlobalRole,
  HackathonMemberRole,
  HackathonStatus,
  JuryAssignmentMode,
  OrganizationStatus,
  ParticipationStatus,
  Prisma,
  SubmissionStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AssignJuryDto,
  AssignSpecialLaureateDto,
  PublishResultsDto,
  SubmitScoreDto,
  UpsertEvaluationConfigDto,
  UpsertPrizesDto,
} from './dto/evaluation.dto';
import { computeDeterministicRanking, RankedEntry } from './ranking.engine';

const CONFIG_LOCKED_STATUSES: readonly HackathonStatus[] = [
  HackathonStatus.EVALUATION,
  HackathonStatus.CLOSED,
  HackathonStatus.RESULTS_PUBLISHED,
  HackathonStatus.ARCHIVED,
  HackathonStatus.CANCELLED,
];

const ACTIVE_PARTICIPATION_STATUSES: readonly ParticipationStatus[] = [
  ParticipationStatus.REGISTERED,
  ParticipationStatus.ACCEPTED,
];

@Injectable()
export class EvaluationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  // EVA-01 / EVA-02 : Critères, pondération = 100 %, quorum, mode affectation (RG40)
  async upsertConfig(
    actorId: string,
    hackathonId: string,
    dto: UpsertEvaluationConfigDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.assertOrganizerPermission(
      actorId,
      hackathonId,
      'hackathon.criteria.manage',
    );
    if (CONFIG_LOCKED_STATUSES.includes(hackathon.status)) {
      throw new BadRequestException(
        "RG40: Les critères et le quorum sont verrouillés après le début de l'évaluation.",
      );
    }

    const totalWeight = dto.criteria.reduce((sum, c) => sum + c.weightPercent, 0);
    if (totalWeight !== 100) {
      throw new BadRequestException('La somme des pondérations doit être exactement égale à 100 %.');
    }

    const tieOrders = new Set(dto.criteria.map((c) => c.tieBreakerOrder));
    if (tieOrders.size !== dto.criteria.length) {
      throw new BadRequestException('Les ordres de départage doivent être uniques.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.hackathon.update({
        where: { id: hackathonId },
        data: {
          juryQuorum: dto.juryQuorum,
          juryAssignmentMode: dto.juryAssignmentMode,
        },
      });

      await tx.evaluationCriterion.deleteMany({ where: { hackathonId } });

      for (const criterion of dto.criteria) {
        await tx.evaluationCriterion.create({
          data: {
            hackathonId,
            weightPercent: criterion.weightPercent,
            tieBreakerOrder: criterion.tieBreakerOrder,
            translations: {
              create: criterion.translations.map((t) => ({
                language: t.language,
                label: t.label.trim(),
                description: t.description?.trim() ?? null,
              })),
            },
          },
        });
      }

      await this.audit.record(
        {
          actorId,
          action: 'EVALUATION_CONFIG_UPDATED',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          metadata: { juryQuorum: dto.juryQuorum, juryAssignmentMode: dto.juryAssignmentMode },
          ipAddress,
        },
        tx,
      );

      return tx.evaluationCriterion.findMany({
        where: { hackathonId },
        include: { translations: true },
        orderBy: { tieBreakerOrder: 'asc' },
      });
    });
  }

  // Configuration des prix (RG80)
  async upsertPrizes(
    actorId: string,
    hackathonId: string,
    dto: UpsertPrizesDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.assertOrganizerPermission(
      actorId,
      hackathonId,
      'hackathon.criteria.manage',
    );
    if (hackathon.resultsPublished) {
      throw new BadRequestException('Les prix ne peuvent plus être modifiés après publication des résultats.');
    }

    for (const prize of dto.prizes) {
      if (!prize.isSpecial) {
        if (prize.rankMin === undefined || prize.rankMax === undefined || prize.rankMin > prize.rankMax) {
          throw new BadRequestException('Un prix lié au rang doit définir rankMin <= rankMax.');
        }
      }
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.prize.deleteMany({ where: { hackathonId } });

      for (const prize of dto.prizes) {
        await tx.prize.create({
          data: {
            hackathonId,
            rankMin: prize.isSpecial ? null : prize.rankMin ?? 1,
            rankMax: prize.isSpecial ? null : prize.rankMax ?? prize.rankMin ?? 1,
            isSpecial: prize.isSpecial,
            maxWinners: prize.maxWinners,
            translations: {
              create: prize.translations.map((t) => ({
                language: t.language,
                title: t.title.trim(),
                description: t.description?.trim() ?? null,
                reward: t.reward?.trim() ?? null,
              })),
            },
          },
        });
      }

      await this.audit.record(
        {
          actorId,
          action: 'HACKATHON_PRIZES_UPDATED',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          ipAddress,
        },
        tx,
      );

      return tx.prize.findMany({ where: { hackathonId }, include: { translations: true } });
    });
  }

  // EVA-03 : Affectation manuelle d'un juré à une participation (RG42, RG78)
  async assignJury(actorId: string, hackathonId: string, dto: AssignJuryDto, ipAddress?: string) {
    const hackathon = await this.assertOrganizerPermission(
      actorId,
      hackathonId,
      'hackathon.criteria.manage',
    );

    const [juryMember, participation] = await Promise.all([
      this.prisma.hackathonMember.findFirst({
        where: { id: dto.juryMemberId, hackathonId, role: HackathonMemberRole.JURY },
      }),
      this.prisma.participation.findFirst({
        where: { id: dto.participationId, hackathonId, status: { in: [...ACTIVE_PARTICIPATION_STATUSES] } },
      }),
    ]);

    if (!juryMember) {
      throw new NotFoundException('Membre du jury introuvable sur ce hackathon.');
    }
    if (!participation) {
      throw new NotFoundException('Participation active introuvable.');
    }

    const conflict = await this.prisma.participationMember.findFirst({
      where: { participationId: participation.id, userId: juryMember.userId, leftAt: null },
    });
    if (conflict) {
      throw new ForbiddenException("RG42: Un juré ne peut pas être affecté à une équipe dont il est membre.");
    }

    const assignment = await this.prisma.juryAssignment.upsert({
      where: {
        hackathonId_juryMemberId_participationId: {
          hackathonId,
          juryMemberId: juryMember.id,
          participationId: participation.id,
        },
      },
      update: {},
      create: {
        hackathonId,
        juryMemberId: juryMember.id,
        participationId: participation.id,
      },
    });

    await this.audit.record({
      actorId,
      action: 'JURY_ASSIGNED',
      targetType: 'JuryAssignment',
      targetId: assignment.id,
      organizationId: hackathon.organizationId,
      metadata: { juryMemberId: juryMember.id, participationId: participation.id },
      ipAddress,
    });

    return assignment;
  }

  // EVA-04 : Liste des soumissions visibles au juré pendant EVALUATION (RG42, RG78)
  async getJurySubmissions(actorId: string, actorRole: GlobalRole, hackathonId: string) {
    const { hackathon, juryMember } = await this.assertJuryMember(actorId, hackathonId);
    if (hackathon.status !== HackathonStatus.EVALUATION) {
      throw new BadRequestException("L'espace d'évaluation du jury est actif uniquement pendant la phase EVALUATION.");
    }

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const participations = await tx.participation.findMany({
        where: {
          hackathonId,
          status: { in: [...ACTIVE_PARTICIPATION_STATUSES] },
          submissionStatus: { in: [SubmissionStatus.SUBMITTED, SubmissionStatus.LOCKED] },
          members: { none: { userId: actorId, leftAt: null } },
          ...(hackathon.juryAssignmentMode === JuryAssignmentMode.MANUAL
            ? { juryAssignments: { some: { juryMemberId: juryMember.id } } }
            : {}),
        },
        include: {
          team: { select: { id: true, name: true } },
          project: {
            select: {
              id: true,
              title: true,
              description: true,
              submissions: {
                orderBy: { version: 'desc' },
                take: 1,
                include: {
                  files: true,
                  evaluations: { where: { juryMemberId: juryMember.id } },
                },
              },
            },
          },
        },
      });
      return participations.filter((p) => p.project !== null && p.project.submissions.length > 0);
    });
  }

  // EVA-05 / EVA-06 : Notation critère par critère 0..10 (RG41, RG42, RG75, RG78)
  async submitScore(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
    submissionId: string,
    dto: SubmitScoreDto,
    ipAddress?: string,
  ) {
    const { hackathon, juryMember } = await this.assertJuryMember(actorId, hackathonId);
    if (hackathon.status !== HackathonStatus.EVALUATION) {
      throw new BadRequestException("La notation n'est possible que pendant la phase d'évaluation.");
    }
    if (hackathon.isSuspended || hackathon.organization.status === OrganizationStatus.SUSPENDED) {
      throw new ForbiddenException('RG67: Ce hackathon est suspendu.');
    }

    const criterion = await this.prisma.evaluationCriterion.findFirst({
      where: { id: dto.criterionId, hackathonId },
    });
    if (!criterion) {
      throw new NotFoundException("Critère d'évaluation introuvable pour ce hackathon.");
    }

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const submission = await tx.submission.findUnique({
        where: { id: submissionId },
        include: { project: { include: { participation: true } } },
      });
      if (!submission || submission.project.participation.hackathonId !== hackathonId) {
        throw new NotFoundException('Soumission introuvable pour ce hackathon.');
      }

      const participation = submission.project.participation;
      const conflict = await tx.participationMember.findFirst({
        where: { participationId: participation.id, userId: actorId, leftAt: null },
      });
      if (conflict) {
        throw new ForbiddenException('RG42: Un juré ne peut pas évaluer sa propre équipe.');
      }

      if (hackathon.juryAssignmentMode === JuryAssignmentMode.MANUAL) {
        const assigned = await tx.juryAssignment.findUnique({
          where: {
            hackathonId_juryMemberId_participationId: {
              hackathonId,
              juryMemberId: juryMember.id,
              participationId: participation.id,
            },
          },
        });
        if (!assigned) {
          throw new ForbiddenException("RG78: Cette soumission ne vous est pas affectée.");
        }
      }

      const existing = await tx.evaluation.findUnique({
        where: {
          juryMemberId_submissionId_criterionId: {
            juryMemberId: juryMember.id,
            submissionId,
            criterionId: dto.criterionId,
          },
        },
      });
      if (existing?.isFinalized) {
        throw new ConflictException('RG41: Une note validée ne peut pas être soumise une seconde fois.');
      }

      const saved = existing
        ? await tx.evaluation.update({
            where: { id: existing.id },
            data: {
              score: dto.score,
              comment: dto.comment?.trim() ?? null,
              isFinalized: dto.finalize,
            },
          })
        : await tx.evaluation.create({
            data: {
              juryMemberId: juryMember.id,
              submissionId,
              criterionId: dto.criterionId,
              score: dto.score,
              comment: dto.comment?.trim() ?? null,
              isFinalized: dto.finalize,
            },
          });

      if (dto.finalize) {
        await this.audit.record(
          {
            actorId,
            action: 'EVALUATION_SCORE_FINALIZED',
            targetType: 'Evaluation',
            targetId: saved.id,
            organizationId: hackathon.organizationId,
            metadata: { hackathonId, submissionId, criterionId: dto.criterionId },
            ipAddress,
          },
          tx,
        );
      }

      return saved;
    });
  }

  // EVA-07 : Suivi du quorum par soumission pour l'organisateur (RG77)
  async getEvaluationProgress(actorId: string, actorRole: GlobalRole, hackathonId: string) {
    const hackathon = await this.assertOrganizerAnyPermission(actorId, hackathonId, [
      'hackathon.monitor',
      'hackathon.criteria.manage',
    ]);

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const [criteriaCount, participations] = await Promise.all([
        tx.evaluationCriterion.count({ where: { hackathonId } }),
        tx.participation.findMany({
          where: {
            hackathonId,
            status: { in: [...ACTIVE_PARTICIPATION_STATUSES] },
            submissionStatus: { in: [SubmissionStatus.SUBMITTED, SubmissionStatus.LOCKED] },
          },
          include: {
            team: { select: { id: true, name: true } },
            project: {
              select: {
                id: true,
                submissions: {
                  orderBy: { version: 'desc' },
                  take: 1,
                  include: { evaluations: { where: { isFinalized: true } } },
                },
              },
            },
          },
        }),
      ]);

      return {
        juryQuorum: hackathon.juryQuorum,
        criteriaCount,
        submissions: participations.map((p) => {
          const latest = p.project?.submissions[0];
          const byJury = new Map<string, Set<string>>();
          for (const ev of latest?.evaluations ?? []) {
            const set = byJury.get(ev.juryMemberId) ?? new Set<string>();
            set.add(ev.criterionId);
            byJury.set(ev.juryMemberId, set);
          }
          const completedJuries = Array.from(byJury.values()).filter(
            (set) => criteriaCount > 0 && set.size >= criteriaCount,
          ).length;

          return {
            participationId: p.id,
            teamName: p.team.name,
            submissionId: latest?.id ?? null,
            completedJuries,
            quorumReached: completedJuries >= hackathon.juryQuorum,
          };
        }),
      };
    });
  }

  // EVA-09 : Aperçu classement & scores réservé à l'organisateur avant publication (RG43, RG63)
  async getOrganizerRankingPreview(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
  ): Promise<RankedEntry[]> {
    const hackathon = await this.assertOrganizerAnyPermission(actorId, hackathonId, [
      'results.publish',
      'hackathon.monitor',
    ]);

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) =>
      this.computeHackathonRanking(tx, hackathon.id, hackathon.juryQuorum),
    );
  }

  // EVA-11 : Clôture de l'évaluation -> CLOSED uniquement si quorum atteint (RG77)
  async closeEvaluation(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
    ipAddress?: string,
  ) {
    const hackathon = await this.assertOrganizerPermission(
      actorId,
      hackathonId,
      'hackathon.update',
    );
    if (hackathon.status !== HackathonStatus.EVALUATION) {
      throw new BadRequestException("Le hackathon doit être à l'état EVALUATION.");
    }

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const ranking = await this.computeHackathonRanking(tx, hackathonId, hackathon.juryQuorum);
      await this.syncRankBasedLaureates(tx, hackathonId, ranking);

      const updated = await tx.hackathon.update({
        where: { id: hackathonId },
        data: { status: HackathonStatus.CLOSED },
      });

      await this.audit.record(
        {
          actorId,
          action: 'HACKATHON_EVALUATION_CLOSED',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          metadata: { rankedCount: ranking.length },
          ipAddress,
        },
        tx,
      );

      return { hackathon: updated, ranking };
    });
  }

  // EVA-10 : Attribution manuelle d'un prix spécial (RG80)
  async assignSpecialLaureate(
    actorId: string,
    hackathonId: string,
    dto: AssignSpecialLaureateDto,
    ipAddress?: string,
  ) {
    const hackathon = await this.assertOrganizerPermission(actorId, hackathonId, 'results.publish');
    if (hackathon.status !== HackathonStatus.CLOSED && hackathon.status !== HackathonStatus.RESULTS_PUBLISHED) {
      throw new BadRequestException("L'attribution des prix requiert la clôture préalable de l'évaluation.");
    }

    const [prize, participation] = await Promise.all([
      this.prisma.prize.findFirst({ where: { id: dto.prizeId, hackathonId } }),
      this.prisma.participation.findFirst({
        where: { id: dto.participationId, hackathonId, status: { in: [...ACTIVE_PARTICIPATION_STATUSES] } },
      }),
    ]);

    if (!prize || !prize.isSpecial) {
      throw new BadRequestException('Ce prix doit exister et être configuré comme prix spécial.');
    }
    if (!participation) {
      throw new NotFoundException('Participation active introuvable.');
    }

    const existingWinners = await this.prisma.laureate.count({
      where: { prizeId: prize.id, deletedAt: null },
    });
    if (existingWinners >= prize.maxWinners) {
      throw new BadRequestException('Nombre maximal de lauréats atteint pour ce prix.');
    }

    const laureate = await this.prisma.laureate.create({
      data: {
        hackathonId,
        participationId: participation.id,
        prizeId: prize.id,
        rank: null,
        isTiedRank: false,
      },
    });

    await this.audit.record({
      actorId,
      action: 'LAUREATE_SPECIAL_ASSIGNED',
      targetType: 'Laureate',
      targetId: laureate.id,
      organizationId: hackathon.organizationId,
      metadata: { prizeId: prize.id, participationId: participation.id },
      ipAddress,
    });

    return laureate;
  }

  // EVA-12 : Publication niveau (a) — classement et lauréats (RG44, RG45, RG52)
  async publishResults(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
    dto: PublishResultsDto,
    ipAddress?: string,
  ) {
    if (!dto.confirmPublication) {
      throw new BadRequestException('Une confirmation explicite est requise pour publier les résultats.');
    }

    const hackathon = await this.assertOrganizerPermission(actorId, hackathonId, 'results.publish');
    if (hackathon.status !== HackathonStatus.CLOSED) {
      throw new BadRequestException('Le hackathon doit être clos avant la publication des résultats.');
    }

    return this.prisma.runWithRlsContext({ userId: actorId, globalRole: actorRole }, async (tx) => {
      const ranking = await this.computeHackathonRanking(tx, hackathonId, hackathon.juryQuorum);
      await this.syncRankBasedLaureates(tx, hackathonId, ranking);

      const updated = await tx.hackathon.update({
        where: { id: hackathonId },
        data: {
          status: HackathonStatus.RESULTS_PUBLISHED,
          resultsPublished: true,
          resultsPublishedAt: new Date(),
        },
      });

      await this.audit.record(
        {
          actorId,
          action: 'RESULTS_PUBLISHED_LEVEL_A',
          targetType: 'Hackathon',
          targetId: hackathonId,
          organizationId: hackathon.organizationId,
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  // EVA-13 : Publication niveau (b) — notes détaillées et commentaires (RG52 : jamais avant a)
  async publishDetailedScores(
    actorId: string,
    hackathonId: string,
    dto: PublishResultsDto,
    ipAddress?: string,
  ) {
    if (!dto.confirmPublication) {
      throw new BadRequestException('Confirmation explicite requise.');
    }

    const hackathon = await this.assertOrganizerPermission(
      actorId,
      hackathonId,
      'results.publish_details',
    );
    if (!hackathon.resultsPublished) {
      throw new BadRequestException(
        'RG52: Les notes détaillées (niveau b) ne peuvent jamais être publiées avant les résultats (niveau a).',
      );
    }

    const updated = await this.prisma.hackathon.update({
      where: { id: hackathonId },
      data: {
        detailedScoresPublished: true,
        detailedScoresPublishedAt: new Date(),
      },
    });

    await this.audit.record({
      actorId,
      action: 'RESULTS_PUBLISHED_LEVEL_B',
      targetType: 'Hackathon',
      targetId: hackathonId,
      organizationId: hackathon.organizationId,
      ipAddress,
    });

    return updated;
  }

  // EVA-14 : Consultation anonymisée des notes par les membres de l'équipe (RG43, RG52, §16.1 #3)
  async getMyTeamScores(actorId: string, hackathonId: string, participationId: string) {
    const [hackathon, membership] = await Promise.all([
      this.prisma.hackathon.findFirst({
        where: { id: hackathonId, deletedAt: null },
        select: { id: true, resultsPublished: true, detailedScoresPublished: true },
      }),
      this.prisma.participationMember.findFirst({
        where: { participationId, hackathonId, userId: actorId, leftAt: null },
      }),
    ]);

    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (!membership) {
      throw new ForbiddenException("Vous n'êtes pas membre actif de cette participation.");
    }
    if (!hackathon.resultsPublished || !hackathon.detailedScoresPublished) {
      return {
        available: false,
        message: 'Les notes détaillées ne sont pas encore disponibles.',
        scores: [],
      };
    }

    const evaluations = await this.prisma.evaluation.findMany({
      where: {
        isFinalized: true,
        submission: { project: { participationId } },
      },
      include: { criterion: { include: { translations: true } } },
      orderBy: [{ criterion: { tieBreakerOrder: 'asc' } }, { createdAt: 'asc' }],
    });

    const juryAliases = new Map<string, string>();
    let aliasCounter = 1;
    const anonymized = evaluations.map((ev) => {
      if (!juryAliases.has(ev.juryMemberId)) {
        juryAliases.set(ev.juryMemberId, `Juré #${aliasCounter++}`);
      }
      return {
        juryLabel: juryAliases.get(ev.juryMemberId),
        criterionId: ev.criterionId,
        criterionTranslations: ev.criterion.translations,
        score: ev.score,
        comment: ev.comment,
      };
    });

    return { available: true, scores: anonymized };
  }

  // EVA-15 : Liste publique des lauréats (RG45 : vide/masqué avant publication)
  async getPublicResults(hackathonId: string) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
      select: { id: true, resultsPublished: true, resultsPublishedAt: true },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (!hackathon.resultsPublished) {
      return { published: false, laureates: [] };
    }

    const laureates = await this.prisma.laureate.findMany({
      where: { hackathonId, deletedAt: null },
      include: {
        prize: { include: { translations: true } },
        participation: {
          select: {
            id: true,
            team: { select: { id: true, name: true } },
            project: {
              select: { id: true, title: true, visibility: true, isHidden: true },
            },
          },
        },
      },
      orderBy: [{ rank: 'asc' }, { awardedAt: 'asc' }],
    });

    return {
      published: true,
      publishedAt: hackathon.resultsPublishedAt,
      laureates: laureates.map((l) => ({
        id: l.id,
        rank: l.rank,
        isTiedRank: l.isTiedRank,
        finalScore: l.finalScore,
        prize: l.prize,
        team: l.participation.team,
        project:
          l.participation.project &&
          l.participation.project.visibility === 'PUBLIC' &&
          !l.participation.project.isHidden
            ? { id: l.participation.project.id, title: l.participation.project.title }
            : null,
      })),
    };
  }

  // EVA-16 : Export CSV des résultats pour l'organisateur
  async exportResultsCsv(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
  ): Promise<string> {
    const hackathon = await this.assertOrganizerAnyPermission(actorId, hackathonId, [
      'results.publish',
      'hackathon.monitor',
    ]);

    const ranking = await this.prisma.runWithRlsContext(
      { userId: actorId, globalRole: actorRole },
      async (tx) => this.computeHackathonRanking(tx, hackathon.id, hackathon.juryQuorum),
    );
    const laureates = await this.prisma.laureate.findMany({
      where: { hackathonId, deletedAt: null },
      include: { prize: { include: { translations: true } } },
    });

    const header = ['rank', 'tied', 'team_name', 'final_score', 'jury_count', 'prizes'].join(',');
    const lines = ranking.map((entry) => {
      const prizes = laureates
        .filter((l) => l.participationId === entry.participationId)
        .map((l) => l.prize.translations[0]?.title ?? l.prizeId)
        .join(' | ');
      return [
        entry.rank,
        entry.isTiedRank ? 'YES' : 'NO',
        this.escapeCsvCell(entry.teamName),
        entry.finalScore.toFixed(3),
        entry.juryCount,
        this.escapeCsvCell(prizes),
      ].join(',');
    });

    return [header, ...lines].join('\n');
  }

  // EVA-07 : Relance des jurés n’ayant pas finalisé toutes leurs évaluations
  async remindOverdueJuries(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
    ipAddress?: string,
  ) {
    const hackathon = await this.assertOrganizerAnyPermission(actorId, hackathonId, [
      'hackathon.monitor',
      'hackathon.criteria.manage',
    ]);

    const overdueUserIds = await this.prisma.runWithRlsContext(
      { userId: actorId, globalRole: actorRole },
      async (tx) => {
        const [criteriaCount, juries, participations, assignments] = await Promise.all([
          tx.evaluationCriterion.count({ where: { hackathonId } }),
          tx.hackathonMember.findMany({
            where: { hackathonId, role: HackathonMemberRole.JURY },
            select: { id: true, userId: true },
          }),
          tx.participation.findMany({
            where: {
              hackathonId,
              status: { in: [...ACTIVE_PARTICIPATION_STATUSES] },
              submissionStatus: { in: [SubmissionStatus.SUBMITTED, SubmissionStatus.LOCKED] },
            },
            include: {
              members: { where: { leftAt: null }, select: { userId: true } },
              project: {
                select: {
                  submissions: {
                    orderBy: { version: 'desc' },
                    take: 1,
                    include: { evaluations: { where: { isFinalized: true } } },
                  },
                },
              },
            },
          }),
          tx.juryAssignment.findMany({
            where: { hackathonId },
            select: { juryMemberId: true, participationId: true },
          }),
        ]);

        if (criteriaCount === 0 || participations.length === 0) {
          return { overdue: [], totalJuries: juries.length };
        }

        const overdueSet = new Set<string>();
        for (const jury of juries) {
          const targetParticipations =
            hackathon.juryAssignmentMode === JuryAssignmentMode.MANUAL
              ? participations.filter((p) =>
                  assignments.some(
                    (a) => a.juryMemberId === jury.id && a.participationId === p.id,
                  ),
                )
              : participations.filter(
                  (p) => !p.members.some((m) => m.userId === jury.userId),
                );

          const hasPending = targetParticipations.some((p) => {
            const latest = p.project?.submissions[0];
            if (!latest) return false;
            const finalizedCriteria = new Set(
              latest.evaluations
                .filter((e) => e.juryMemberId === jury.id)
                .map((e) => e.criterionId),
            );
            return finalizedCriteria.size < criteriaCount;
          });

          if (hasPending) {
            overdueSet.add(jury.userId);
          }
        }

        return { overdue: Array.from(overdueSet), totalJuries: juries.length };
      },
    );

    for (const userId of overdueUserIds.overdue) {
      await this.notifications?.enqueueNotification(
        userId,
        'MILESTONE_REMINDER',
        undefined,
        `Des évaluations de projets restent en attente sur le hackathon (${hackathon.slug}).`,
      );
    }

    await this.audit.record({
      actorId,
      action: 'EVALUATION_JURY_REMINDER_SENT',
      targetType: 'Hackathon',
      targetId: hackathonId,
      metadata: {
        remindedCount: overdueUserIds.overdue.length,
        totalJuries: overdueUserIds.totalJuries,
      },
      ipAddress,
    });

    return {
      remindedCount: overdueUserIds.overdue.length,
      totalJuries: overdueUserIds.totalJuries,
    };
  }

  // EVA-16 : Export PDF officiel des résultats pour l’organisateur
  async exportResultsPdf(
    actorId: string,
    actorRole: GlobalRole,
    hackathonId: string,
  ): Promise<Buffer> {
    const hackathon = await this.assertOrganizerAnyPermission(actorId, hackathonId, [
      'results.publish',
      'hackathon.monitor',
    ]);

    const [details, ranking, laureates] = await Promise.all([
      this.prisma.hackathon.findUnique({
        where: { id: hackathonId },
        include: {
          translations: true,
          organization: { select: { name: true } },
        },
      }),
      this.prisma.runWithRlsContext(
        { userId: actorId, globalRole: actorRole },
        async (tx) => this.computeHackathonRanking(tx, hackathon.id, hackathon.juryQuorum),
      ),
      this.prisma.laureate.findMany({
        where: { hackathonId, deletedAt: null },
        include: { prize: { include: { translations: true } } },
      }),
    ]);

    const title = details?.translations[0]?.title ?? hackathon.slug;
    const orgName = details?.organization.name ?? 'FasoHack';

    const PDFDocument = require('pdfkit') as typeof import('pdfkit');
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 48 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(18).text('FasoHack — Procès-verbal officiel des résultats', { align: 'left' });
      doc.moveDown(0.4);
      doc.fontSize(12).text(`Hackathon : ${title}`);
      doc.fontSize(10).text(`Organisation : ${orgName}`);
      doc.text(`Quorum jury requis : ${hackathon.juryQuorum} | Date d’export : ${new Date().toISOString().slice(0, 10)}`);
      doc.moveDown(1);

      if (ranking.length === 0) {
        doc.fontSize(11).text('Aucune équipe classée disponible pour le moment.');
      } else {
        ranking.forEach((entry) => {
          const prizes = laureates
            .filter((l) => l.participationId === entry.participationId)
            .map((l) => l.prize.translations[0]?.title ?? l.prizeId)
            .join(', ');
          const tiedLabel = entry.isTiedRank ? ' [Ex-aequo]' : '';
          const prizeLabel = prizes ? ` — Prix : ${prizes}` : '';
          doc
            .fontSize(11)
            .text(
              `#${entry.rank}${tiedLabel}  ${entry.teamName}  —  Score : ${entry.finalScore.toFixed(3)} (${entry.juryCount} jurés)${prizeLabel}`,
            );
          doc.moveDown(0.35);
        });
      }

      doc.moveDown(1.5);
      doc.fontSize(8).text('Document généré par FasoHack — Conforme aux règles de délibération RG44/RG45.');
      doc.end();
    });
  }

  private async computeHackathonRanking(
    tx: Prisma.TransactionClient,
    hackathonId: string,
    juryQuorum: number,
  ): Promise<RankedEntry[]> {
    const [criteria, participations] = await Promise.all([
      tx.evaluationCriterion.findMany({
        where: { hackathonId },
        orderBy: { tieBreakerOrder: 'asc' },
      }),
      tx.participation.findMany({
        where: {
          hackathonId,
          status: { in: [...ACTIVE_PARTICIPATION_STATUSES] },
          submissionStatus: { in: [SubmissionStatus.SUBMITTED, SubmissionStatus.LOCKED] },
        },
        include: {
          team: { select: { id: true, name: true } },
          project: {
            select: {
              id: true,
              submissions: {
                orderBy: { version: 'desc' },
                take: 1,
                include: { evaluations: { where: { isFinalized: true } } },
              },
            },
          },
        },
      }),
    ]);

    const inputs = participations
      .filter((p) => p.project && p.project.submissions.length > 0)
      .map((p) => {
        const latest = p.project!.submissions[0];
        return {
          participationId: p.id,
          teamId: p.team.id,
          teamName: p.team.name,
          submissionId: latest.id,
          evaluations: latest.evaluations,
        };
      });

    return computeDeterministicRanking(inputs, criteria, juryQuorum);
  }

  private async syncRankBasedLaureates(
    tx: Prisma.TransactionClient,
    hackathonId: string,
    ranking: RankedEntry[],
  ): Promise<void> {
    await tx.laureate.updateMany({
      where: { hackathonId, deletedAt: null, prize: { isSpecial: false } },
      data: { deletedAt: new Date() },
    });

    const rankPrizes = await tx.prize.findMany({
      where: { hackathonId, isSpecial: false },
      orderBy: { rankMin: 'asc' },
    });

    for (const prize of rankPrizes) {
      const min = prize.rankMin ?? 1;
      const max = prize.rankMax ?? min;
      const winners = ranking
        .filter((entry) => entry.rank >= min && entry.rank <= max)
        .slice(0, prize.maxWinners);

      for (const winner of winners) {
        await tx.laureate.create({
          data: {
            hackathonId,
            participationId: winner.participationId,
            prizeId: prize.id,
            rank: winner.rank,
            isTiedRank: winner.isTiedRank,
            finalScore: winner.finalScore,
          },
        });
      }
    }
  }

  private async assertJuryMember(actorId: string, hackathonId: string) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
      include: { organization: { select: { status: true } } },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }

    const juryMember = await this.prisma.hackathonMember.findUnique({
      where: {
        hackathonId_userId_role: {
          hackathonId,
          userId: actorId,
          role: HackathonMemberRole.JURY,
        },
      },
    });
    if (!juryMember) {
      throw new ForbiddenException("Vous n'êtes pas membre du jury pour ce hackathon.");
    }
    return { hackathon, juryMember };
  }

  private async assertOrganizerPermission(
    actorId: string,
    hackathonId: string,
    permissionCode: string,
  ) {
    return this.assertOrganizerAnyPermission(actorId, hackathonId, [permissionCode]);
  }

  private async assertOrganizerAnyPermission(
    actorId: string,
    hackathonId: string,
    permissionCodes: readonly string[],
  ) {
    const hackathon = await this.prisma.hackathon.findFirst({
      where: { id: hackathonId, deletedAt: null },
      include: { organization: { select: { status: true } } },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (hackathon.isSuspended || hackathon.organization.status === OrganizationStatus.SUSPENDED) {
      throw new ForbiddenException('RG67: Ce hackathon ou son organisation est suspendu.');
    }

    const [hackPerms, orgPerms] = await Promise.all([
      this.authz.getHackathonPermissions(actorId, hackathonId),
      this.authz.getOrganizationPermissions(actorId, hackathon.organizationId),
    ]);

    const hasHackPerm = permissionCodes.some((code) => hackPerms.has(code));
    const isOrgAdmin = orgPerms.has('organisation.members.manage');

    if (!hasHackPerm && !isOrgAdmin) {
      throw new ForbiddenException("Droits d'organisation insuffisants sur ce hackathon.");
    }
    return hackathon;
  }

  private escapeCsvCell(raw: string): string {
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
}
