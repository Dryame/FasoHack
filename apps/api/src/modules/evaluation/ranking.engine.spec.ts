import { BadRequestException } from '@nestjs/common';
import { computeDeterministicRanking } from './ranking.engine';

describe('computeDeterministicRanking (RG76, RG77, RG79)', () => {
  const criteria = [
    { id: 'c-impact', weightPercent: 60, tieBreakerOrder: 1 },
    { id: 'c-tech', weightPercent: 40, tieBreakerOrder: 2 },
  ];

  it('bloque tout classement si une soumission est sous le quorum (RG77)', () => {
    expect(() =>
      computeDeterministicRanking(
        [
          {
            participationId: 'p1',
            teamId: 't1',
            teamName: 'Alpha',
            submissionId: 's1',
            evaluations: [
              { juryMemberId: 'j1', criterionId: 'c-impact', score: 8, isFinalized: true },
              { juryMemberId: 'j1', criterionId: 'c-tech', score: 8, isFinalized: true },
            ],
          },
        ],
        criteria,
        2,
      ),
    ).toThrow(BadRequestException);
  });

  it('départage par le critère prioritaire puis partage le rang et saute les suivants (RG79)', () => {
    const ranking = computeDeterministicRanking(
      [
        {
          participationId: 'p1',
          teamId: 't1',
          teamName: 'Équipe A',
          submissionId: 's1',
          evaluations: [
            { juryMemberId: 'j1', criterionId: 'c-impact', score: 8, isFinalized: true },
            { juryMemberId: 'j1', criterionId: 'c-tech', score: 8, isFinalized: true },
            { juryMemberId: 'j2', criterionId: 'c-impact', score: 8, isFinalized: true },
            { juryMemberId: 'j2', criterionId: 'c-tech', score: 8, isFinalized: true },
          ],
        },
        {
          participationId: 'p2',
          teamId: 't2',
          teamName: 'Équipe B',
          submissionId: 's2',
          evaluations: [
            { juryMemberId: 'j1', criterionId: 'c-impact', score: 8, isFinalized: true },
            { juryMemberId: 'j1', criterionId: 'c-tech', score: 8, isFinalized: true },
            { juryMemberId: 'j2', criterionId: 'c-impact', score: 8, isFinalized: true },
            { juryMemberId: 'j2', criterionId: 'c-tech', score: 8, isFinalized: true },
          ],
        },
        {
          participationId: 'p3',
          teamId: 't3',
          teamName: 'Équipe C',
          submissionId: 's3',
          evaluations: [
            { juryMemberId: 'j1', criterionId: 'c-impact', score: 7, isFinalized: true },
            { juryMemberId: 'j1', criterionId: 'c-tech', score: 6, isFinalized: true },
            { juryMemberId: 'j2', criterionId: 'c-impact', score: 7, isFinalized: true },
            { juryMemberId: 'j2', criterionId: 'c-tech', score: 6, isFinalized: true },
          ],
        },
      ],
      criteria,
      2,
    );

    expect(ranking.map((r) => ({ id: r.participationId, rank: r.rank, tied: r.isTiedRank }))).toEqual([
      { id: 'p1', rank: 1, tied: true },
      { id: 'p2', rank: 1, tied: true },
      { id: 'p3', rank: 3, tied: false },
    ]);
  });

  it('départage deux scores globaux identiques grâce à tieBreakerOrder (RG79)', () => {
    const equalWeightCriteria = [
      { id: 'c-1', weightPercent: 50, tieBreakerOrder: 1 },
      { id: 'c-2', weightPercent: 50, tieBreakerOrder: 2 },
    ];
    const ranking = computeDeterministicRanking(
      [
        {
          participationId: 'p-low-tie',
          teamId: 't1',
          teamName: 'Équipe 1',
          submissionId: 's1',
          evaluations: [
            { juryMemberId: 'j1', criterionId: 'c-1', score: 6, isFinalized: true },
            { juryMemberId: 'j1', criterionId: 'c-2', score: 10, isFinalized: true },
          ],
        },
        {
          participationId: 'p-high-tie',
          teamId: 't2',
          teamName: 'Équipe 2',
          submissionId: 's2',
          evaluations: [
            { juryMemberId: 'j1', criterionId: 'c-1', score: 9, isFinalized: true },
            { juryMemberId: 'j1', criterionId: 'c-2', score: 7, isFinalized: true },
          ],
        },
      ],
      equalWeightCriteria,
      1,
    );

    expect(ranking[0].participationId).toBe('p-high-tie');
    expect(ranking[0].rank).toBe(1);
    expect(ranking[1].rank).toBe(2);
    expect(ranking[0].isTiedRank).toBe(false);
  });
});
