import { BadRequestException } from '@nestjs/common';
import { LanguageCode } from '@prisma/client';
import type { PrismaService } from '../../database/prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { AuthorizationService } from '../authorization/authorization.service';
import { HackathonsService } from './hackathons.service';

describe('HackathonsService (RG85 bilinguisme & RG86 chronologie)', () => {
  const service = new HackathonsService(
    {} as PrismaService,
    {} as AuthorizationService,
    {} as AuditService,
  );

  it('RG86 : valide la chaîne de 7 dates cohérentes', () => {
    expect(() =>
      service.assertChronologicalDates({
        registrationOpensAt: '2026-12-01T08:00:00Z',
        registrationClosesAt: '2026-12-10T23:59:00Z',
        startsAt: '2026-12-11T08:00:00Z',
        submissionDeadline: '2026-12-13T16:00:00Z',
        endsAt: '2026-12-13T18:00:00Z',
        evaluationStartsAt: '2026-12-14T08:00:00Z',
        evaluationEndsAt: '2026-12-15T18:00:00Z',
      }),
    ).not.toThrow();
  });

  it('RG86 : rejette une échéance de soumission postérieure à la fin du hackathon', () => {
    expect(() =>
      service.assertChronologicalDates({
        registrationOpensAt: '2026-12-01T08:00:00Z',
        registrationClosesAt: '2026-12-10T23:59:00Z',
        startsAt: '2026-12-11T08:00:00Z',
        submissionDeadline: '2026-12-14T16:00:00Z',
        endsAt: '2026-12-13T18:00:00Z',
        evaluationStartsAt: '2026-12-14T08:00:00Z',
        evaluationEndsAt: '2026-12-15T18:00:00Z',
      }),
    ).toThrow(BadRequestException);
  });

  it('RG85 : applique le repli vers la langue principale si la langue demandée manque', () => {
    const translations = [{ language: LanguageCode.FR, title: 'FasoHack Ouaga' }];
    const resolved = service.resolveTranslationWithFallback(
      translations,
      LanguageCode.EN,
      LanguageCode.FR,
    );
    expect(resolved?.title).toBe('FasoHack Ouaga');
  });
});
