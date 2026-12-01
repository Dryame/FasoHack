import { BadRequestException } from '@nestjs/common';

export interface RankingCriterion {
  id: string;
  weightPercent: number;
  tieBreakerOrder: number;
}

export interface RankingEvaluationEntry {
  juryMemberId: string;
  criterionId: string;
  score: number;
  isFinalized: boolean;
}

export interface RankingSubmissionInput {
  participationId: string;
  teamId: string;
  teamName: string;
  submissionId: string;
  evaluations: readonly RankingEvaluationEntry[];
}

export interface RankedEntry {
  participationId: string;
  teamId: string;
  teamName: string;
  submissionId: string;
  juryCount: number;
  finalScore: number;
  criterionAverages: Record<string, number>;
  rank: number;
  isTiedRank: boolean;
}

const SCORE_EPSILON = 1e-6;
const SCORE_SCALE = 1000;

function roundThreeDecimals(value: number): number {
  return Math.round(value * SCORE_SCALE) / SCORE_SCALE;
}

function getCompleteJuryIds(
  evaluations: readonly RankingEvaluationEntry[],
  criterionIds: ReadonlySet<string>,
): Set<string> {
  const byJury = new Map<string, Set<string>>();
  for (const ev of evaluations) {
    if (!ev.isFinalized || !criterionIds.has(ev.criterionId)) {
      continue;
    }
    const scoredCriteria = byJury.get(ev.juryMemberId) ?? new Set<string>();
    scoredCriteria.add(ev.criterionId);
    byJury.set(ev.juryMemberId, scoredCriteria);
  }

  const completeJuryIds = new Set<string>();
  for (const [juryId, scored] of byJury.entries()) {
    if (scored.size === criterionIds.size) {
      completeJuryIds.add(juryId);
    }
  }
  return completeJuryIds;
}

function compareEntries(
  a: Omit<RankedEntry, 'rank' | 'isTiedRank'>,
  b: Omit<RankedEntry, 'rank' | 'isTiedRank'>,
  sortedCriteria: readonly RankingCriterion[],
): number {
  if (Math.abs(a.finalScore - b.finalScore) > SCORE_EPSILON) {
    return b.finalScore - a.finalScore;
  }
  for (const criterion of sortedCriteria) {
    const avgA = a.criterionAverages[criterion.id] ?? 0;
    const avgB = b.criterionAverages[criterion.id] ?? 0;
    if (Math.abs(avgA - avgB) > SCORE_EPSILON) {
      return avgB - avgA;
    }
  }
  return a.participationId.localeCompare(b.participationId);
}

function areScoresAndTieBreakersEqual(
  a: Omit<RankedEntry, 'rank' | 'isTiedRank'>,
  b: Omit<RankedEntry, 'rank' | 'isTiedRank'>,
  sortedCriteria: readonly RankingCriterion[],
): boolean {
  if (Math.abs(a.finalScore - b.finalScore) > SCORE_EPSILON) {
    return false;
  }
  for (const criterion of sortedCriteria) {
    const avgA = a.criterionAverages[criterion.id] ?? 0;
    const avgB = b.criterionAverages[criterion.id] ?? 0;
    if (Math.abs(avgA - avgB) > SCORE_EPSILON) {
      return false;
    }
  }
  return true;
}

// RG76, RG77, RG79 : Calcul déterministe, contrôle du quorum et départage strict
export function computeDeterministicRanking(
  submissions: readonly RankingSubmissionInput[],
  criteria: readonly RankingCriterion[],
  juryQuorum: number,
): RankedEntry[] {
  if (criteria.length === 0) {
    throw new BadRequestException("Aucun critère d'évaluation configuré.");
  }

  const sortedCriteria = [...criteria].sort(
    (a, b) => a.tieBreakerOrder - b.tieBreakerOrder || b.weightPercent - a.weightPercent,
  );
  const criterionIds = new Set(sortedCriteria.map((c) => c.id));

  const aggregated: Array<Omit<RankedEntry, 'rank' | 'isTiedRank'>> = [];

  for (const sub of submissions) {
    const completeJuryIds = getCompleteJuryIds(sub.evaluations, criterionIds);
    if (completeJuryIds.size < juryQuorum) {
      throw new BadRequestException(
        `RG77: Quorum de jurés non atteint pour la soumission ${sub.submissionId} (${completeJuryIds.size}/${juryQuorum}).`,
      );
    }

    const criterionAverages: Record<string, number> = {};
    let weightedSum = 0;

    for (const criterion of sortedCriteria) {
      const scores = sub.evaluations
        .filter(
          (ev) =>
            ev.isFinalized &&
            ev.criterionId === criterion.id &&
            completeJuryIds.has(ev.juryMemberId),
        )
        .map((ev) => ev.score);

      const avg = scores.reduce((acc, val) => acc + val, 0) / completeJuryIds.size;
      criterionAverages[criterion.id] = roundThreeDecimals(avg);
      weightedSum += avg * (criterion.weightPercent / 100);
    }

    aggregated.push({
      participationId: sub.participationId,
      teamId: sub.teamId,
      teamName: sub.teamName,
      submissionId: sub.submissionId,
      juryCount: completeJuryIds.size,
      finalScore: roundThreeDecimals(weightedSum),
      criterionAverages,
    });
  }

  aggregated.sort((a, b) => compareEntries(a, b, sortedCriteria));

  const ranked: RankedEntry[] = [];
  for (let i = 0; i < aggregated.length; i += 1) {
    const current = aggregated[i];
    const previous = i > 0 ? ranked[i - 1] : null;
    const isTiedWithPrevious =
      previous !== null && areScoresAndTieBreakersEqual(current, previous, sortedCriteria);

    const rank = isTiedWithPrevious && previous !== null ? previous.rank : i + 1;
    if (isTiedWithPrevious && previous !== null) {
      previous.isTiedRank = true;
    }

    ranked.push({
      ...current,
      rank,
      isTiedRank: isTiedWithPrevious,
    });
  }

  return ranked;
}
