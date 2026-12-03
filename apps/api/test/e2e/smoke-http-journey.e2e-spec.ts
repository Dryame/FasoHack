import {
  GlobalRole,
  HackathonMemberRole,
  HackathonStatus,
  JuryAssignmentMode,
  LanguageCode,
  LocationMode,
  ProfileType,
  ProjectVisibility,
} from '@prisma/client';
import { authenticator } from 'otplib';
import {
  createE2eHarness,
  mergeCookieHeader,
  type E2eTestContext,
} from './helpers/e2e-harness';

function extractTokenFromEmail(text: string): string {
  const match = text.match(/token=([A-Za-z0-9_-]+)/);
  if (!match) {
    throw new Error(`Jeton introuvable dans le courriel de test : ${text}`);
  }
  return match[1];
}

describe('Smoke E2E HTTP complet — Inscription → 2FA → Hackathon → Soumission → Jury → Publication', () => {
  let ctx: E2eTestContext;

  beforeAll(async () => {
    ctx = await createE2eHarness();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('exécute le cycle de vie complet de bout en bout via HTTP', async () => {
    ctx.mailerService.clearTestOutbox();
    const adminEmail = `smoke-admin-${ctx.runId}@test.fasohack.bf`;
    const adminPass = 'FasoHack!2026#Admin';

    // 1. Inscription CLIENT_ADMIN + capture lien vérification MailerService + activation
    const regAdmin = await ctx.request('/auth/register', {
      method: 'POST',
      body: {
        email: adminEmail,
        password: adminPass,
        firstName: 'Issa',
        lastName: 'Kaboré',
        profileType: ProfileType.STARTUP,
        globalRole: GlobalRole.CLIENT_ADMIN,
        termsAccepted: true,
        privacyAccepted: true,
      },
    });
    expect(regAdmin.status).toBe(201);

    const verifyEmailText = ctx.mailerService
      .getTestOutbox()
      .find((m) => m.to === adminEmail)?.text;
    expect(verifyEmailText).toBeDefined();
    const verifyToken = extractTokenFromEmail(verifyEmailText!);

    const verifyRes = await ctx.request('/auth/verify-email', {
      method: 'POST',
      body: { token: verifyToken },
    });
    expect([200, 201]).toContain(verifyRes.status);

    // 2. Connexion + configuration 2FA obligatoire (RG04)
    const loginRes = await ctx.request<{ status: string }>('/auth/login', {
      method: 'POST',
      body: { email: adminEmail, password: adminPass },
    });
    expect([200, 201]).toContain(loginRes.status);
    expect(loginRes.data.status).toBe('TWO_FACTOR_SETUP_REQUIRED');
    let adminCookie = mergeCookieHeader('', loginRes.cookies);

    const gen2fa = await ctx.request<{ secret: string }>('/auth/2fa/generate', {
      method: 'POST',
      cookie: adminCookie,
    });
    expect([200, 201]).toContain(gen2fa.status);
    const adminSecret = gen2fa.data.secret;

    const enable2fa = await ctx.request('/auth/2fa/enable', {
      method: 'POST',
      cookie: adminCookie,
      body: { code: authenticator.generate(adminSecret) },
    });
    expect([200, 201]).toContain(enable2fa.status);
    adminCookie = mergeCookieHeader(adminCookie, enable2fa.cookies);

    if (!adminCookie.includes('access_token=')) {
      const login2 = await ctx.request('/auth/login', {
        method: 'POST',
        body: { email: adminEmail, password: adminPass },
      });
      const challengeCookie = mergeCookieHeader('', login2.cookies);
      const verify2fa = await ctx.request('/auth/2fa/verify', {
        method: 'POST',
        cookie: challengeCookie,
        body: { code: authenticator.generate(adminSecret) },
      });
      expect([200, 201]).toContain(verify2fa.status);
      adminCookie = mergeCookieHeader('', verify2fa.cookies);
    }

    // 3. Organisation + Hackathon + Étapes 2..6 + Publication
    const org = (
      await ctx.request<{ id: string }>('/organizations', {
        method: 'POST',
        cookie: adminCookie,
        body: { name: `Burkina Tech Hub ${ctx.runId}`, type: 'STARTUP' },
      })
    ).data;

    const hackathon = (
      await ctx.request<{ id: string; slug: string }>('/hackathons', {
        method: 'POST',
        cookie: adminCookie,
        body: {
          organizationId: org.id,
          primaryLanguage: LanguageCode.FR,
          locationMode: LocationMode.HYBRID,
          location: 'Ouagadougou',
          translations: [
            {
              language: LanguageCode.FR,
              title: `FasoHack Smoke ${ctx.runId}`,
              theme: 'Santé numérique',
              description: 'Parcours complet HTTP vérifié.',
            },
          ],
        },
      })
    ).data;

    await ctx.request(`/hackathons/${hackathon.id}/steps/2`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { allowedProfiles: [ProfileType.STUDENT, ProfileType.STARTUP], maxTeams: 10 },
    });
    await ctx.request(`/hackathons/${hackathon.id}/steps/3`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: {
        registrationOpensAt: new Date(Date.now() - 72 * 3_600_000).toISOString(),
        registrationClosesAt: new Date(Date.now() - 24 * 3_600_000).toISOString(),
        startsAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
        submissionDeadline: new Date(Date.now() + 24 * 3_600_000).toISOString(),
        endsAt: new Date(Date.now() + 26 * 3_600_000).toISOString(),
        evaluationStartsAt: new Date(Date.now() + 28 * 3_600_000).toISOString(),
        evaluationEndsAt: new Date(Date.now() + 72 * 3_600_000).toISOString(),
      },
    });
    await ctx.request(`/hackathons/${hackathon.id}/steps/4`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { translations: [{ language: LanguageCode.FR, rules: 'Code ouvert.' }] },
    });

    const juror1 = await ctx.createActiveUser();
    const juror2 = await ctx.createActiveUser();
    await ctx.request(`/hackathons/${hackathon.id}/staff`, {
      method: 'PUT',
      cookie: adminCookie,
      body: { userId: juror1.id, role: HackathonMemberRole.JURY },
    });
    await ctx.request(`/hackathons/${hackathon.id}/staff`, {
      method: 'PUT',
      cookie: adminCookie,
      body: { userId: juror2.id, role: HackathonMemberRole.JURY },
    });

    await ctx.request(`/hackathons/${hackathon.id}/evaluation/config`, {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        juryQuorum: 2,
        juryAssignmentMode: JuryAssignmentMode.ALL,
        criteria: [
          {
            weightPercent: 100,
            tieBreakerOrder: 1,
            translations: [{ language: LanguageCode.FR, label: 'Impact global' }],
          },
        ],
      },
    });
    await ctx.request(`/hackathons/${hackathon.id}/prizes`, {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        prizes: [
          {
            rankMin: 1,
            rankMax: 1,
            isSpecial: false,
            maxWinners: 1,
            translations: [{ language: LanguageCode.FR, title: 'Grand Prix Faso' }],
          },
        ],
      },
    });

    const pubHack = await ctx.request(`/hackathons/${hackathon.id}/publish`, {
      method: 'POST',
      cookie: adminCookie,
    });
    expect([200, 201]).toContain(pubHack.status);

    await ctx.request(`/hackathons/${hackathon.id}/phase`, {
      method: 'POST',
      cookie: adminCookie,
      body: { targetStatus: HackathonStatus.REGISTRATION_OPEN },
    });

    // 4. Participant inscrit son équipe, soumet son projet, jury note, publication A+B
    const participant = await ctx.createActiveUser({ profileType: ProfileType.STUDENT });
    const team = (
      await ctx.request<{ id: string }>('/teams', {
        method: 'POST',
        cookie: participant.cookie,
        body: { name: `Équipe Sahel ${ctx.runId}` },
      })
    ).data;

    const participation = (
      await ctx.request<{ id: string }>(`/hackathons/${hackathon.id}/participations`, {
        method: 'POST',
        cookie: participant.cookie,
        body: { teamId: team.id },
      })
    ).data;

    await ctx.request(`/hackathons/${hackathon.id}/participations/${participation.id}/decide`, {
      method: 'POST',
      cookie: adminCookie,
      body: { accept: true },
    });

    await ctx.request(`/hackathons/${hackathon.id}/phase`, {
      method: 'POST',
      cookie: adminCookie,
      body: { targetStatus: HackathonStatus.IN_PROGRESS },
    });

    const project = (
      await ctx.request<{ id: string }>(`/participations/${participation.id}/project`, {
        method: 'PUT',
        cookie: participant.cookie,
        body: {
          title: 'TeleMed Burkina',
          description: 'Plateforme de télémédecine rurale à faible bande passante.',
          license: 'MIT',
        },
      })
    ).data;

    await ctx.request(`/projects/${project.id}/visibility`, {
      method: 'PATCH',
      cookie: participant.cookie,
      body: { visibility: ProjectVisibility.PUBLIC },
    });

    const submission = (
      await ctx.request<{ id: string }>(`/projects/${project.id}/submissions`, {
        method: 'POST',
        cookie: participant.cookie,
        body: {
          title: 'TeleMed v1.0',
          description: 'Livraison complète PWA hors-ligne.',
          codeRepoUrl: 'https://github.com/fasohack/telemed-demo',
        },
      })
    ).data;

    await ctx.request(`/hackathons/${hackathon.id}/phase`, {
      method: 'POST',
      cookie: adminCookie,
      body: { targetStatus: HackathonStatus.EVALUATION },
    });

    const criterion = await ctx.superDb.evaluationCriterion.findFirstOrThrow({
      where: { hackathonId: hIdOr(hackathon.id) },
    });

    await ctx.request(`/hackathons/${hackathon.id}/submissions/${submission.id}/scores`, {
      method: 'POST',
      cookie: juror1.cookie,
      body: { criterionId: criterion.id, score: 9, comment: 'Très solide', finalize: true },
    });
    await ctx.request(`/hackathons/${hackathon.id}/submissions/${submission.id}/scores`, {
      method: 'POST',
      cookie: juror2.cookie,
      body: { criterionId: criterion.id, score: 10, comment: 'Excellent impact', finalize: true },
    });

    await ctx.request(`/hackathons/${hackathon.id}/evaluation/close`, {
      method: 'POST',
      cookie: adminCookie,
    });

    const pubA = await ctx.request(`/hackathons/${hackathon.id}/results/publish`, {
      method: 'POST',
      cookie: adminCookie,
      body: { confirmPublication: true, totpCode: authenticator.generate(adminSecret) },
    });
    expect([200, 201]).toContain(pubA.status);

    const pubB = await ctx.request(`/hackathons/${hackathon.id}/results/publish-details`, {
      method: 'POST',
      cookie: adminCookie,
      body: { confirmPublication: true, totpCode: authenticator.generate(adminSecret) },
    });
    expect([200, 201]).toContain(pubB.status);

    // 5. Vérification publique sans authentification (RG14, RG38, RG45)
    const dirRes = await ctx.request<{ items: Array<{ id: string }> }>(`/hackathons/directory?search=${encodeURIComponent(ctx.runId)}`);
    expect(dirRes.status).toBe(200);
    expect(dirRes.data.items.some((h) => h.id === hackathon.id)).toBe(true);

    const publicResults = await ctx.request<{ laureates: unknown[] }>(
      `/public/hackathons/${hackathon.id}/results`,
    );
    expect(publicResults.status).toBe(200);
    expect(publicResults.data.laureates.length).toBeGreaterThan(0);

    const publicProjects = await ctx.request<Array<{ id: string }>>(
      `/public/hackathons/${hackathon.id}/projects`,
    );
    expect(publicProjects.status).toBe(200);
    expect(publicProjects.data.some((p) => p.id === project.id)).toBe(true);
  });
});

function hIdOr(id: string): string {
  return id;
}
