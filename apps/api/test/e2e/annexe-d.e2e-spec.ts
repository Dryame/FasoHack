import {
  GlobalRole,
  HackathonMemberRole,
  HackathonStatus,
  JuryAssignmentMode,
  LanguageCode,
  LocationMode,
  ParticipationStatus,
  ProfileType,
  ProjectVisibility,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { authenticator } from 'otplib';
import { createE2eHarness, type E2eTestContext } from './helpers/e2e-harness';

describe('Annexe D — Règles de gestion, contraintes PostgreSQL, RLS & Intrusion RG53', () => {
  let ctx: E2eTestContext;

  const nowMs = Date.now();
  const isoOffset = (hours: number) => new Date(nowMs + hours * 3_600_000).toISOString();
  const validDates = {
    registrationOpensAt: isoOffset(-72),
    registrationClosesAt: isoOffset(-24),
    startsAt: isoOffset(-2),
    submissionDeadline: isoOffset(24),
    endsAt: isoOffset(26),
    evaluationStartsAt: isoOffset(28),
    evaluationEndsAt: isoOffset(72),
  };

  beforeAll(async () => {
    ctx = await createE2eHarness();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('RG01 & RG02 : refuse un e-mail en double et interdit auto-attribution SUPER_ADMIN', async () => {
    const email = `rg01-${ctx.runId}@test.fasohack.bf`;
    const first = await ctx.request('/auth/register', {
      method: 'POST',
      body: {
        email,
        password: 'Password!2026',
        firstName: 'Aminata',
        lastName: 'Ouédraogo',
        profileType: ProfileType.STUDENT,
        globalRole: GlobalRole.USER,
        termsAccepted: true,
        privacyAccepted: true,
      },
    });
    expect(first.status).toBe(201);

    const duplicate = await ctx.request('/auth/register', {
      method: 'POST',
      body: {
        email: email.toUpperCase(),
        password: 'Password!2026',
        firstName: 'Aminata',
        lastName: 'Ouédraogo',
        profileType: ProfileType.STUDENT,
        globalRole: GlobalRole.USER,
        termsAccepted: true,
        privacyAccepted: true,
      },
    });
    expect(duplicate.status).toBe(409);

    const superAdminAttempt = await ctx.request('/auth/register', {
      method: 'POST',
      body: {
        email: `rg02-${ctx.runId}@test.fasohack.bf`,
        password: 'Password!2026',
        firstName: 'Hacker',
        lastName: 'Root',
        profileType: ProfileType.SELF_TAUGHT,
        globalRole: GlobalRole.SUPER_ADMIN,
        termsAccepted: true,
        privacyAccepted: true,
      },
    });
    expect(superAdminAttempt.status).toBe(400);
  });

  it('RG16, RG86 & RG85 : valide contraintes CHECK (tailles, 7 dates) et traduction obligatoire', async () => {
    const admin = await ctx.createActiveUser({
      globalRole: GlobalRole.CLIENT_ADMIN,
      withTwoFactor: true,
    });
    const orgRes = await ctx.request<{ id: string }>('/organizations', {
      method: 'POST',
      cookie: admin.cookie,
      body: { name: `Org-${ctx.runId}-1`, type: 'STARTUP' },
    });
    expect(orgRes.status).toBe(201);
    const orgId = orgRes.data.id;

    const hRes = await ctx.request<{ id: string }>('/hackathons', {
      method: 'POST',
      cookie: admin.cookie,
      body: {
        organizationId: orgId,
        primaryLanguage: LanguageCode.FR,
        locationMode: LocationMode.ONSITE,
        location: 'Ouagadougou',
        translations: [
          {
            language: LanguageCode.FR,
            title: `Hack-${ctx.runId}`,
            theme: 'Agritech',
            description: 'Hackathon de test Annexe D complet.',
          },
        ],
      },
    });
    expect(hRes.status).toBe(201);
    const hackathonId = hRes.data.id;

    // RG16 : teamSizeMin > teamSizeMax refusé
    const badSizes = await ctx.request(`/hackathons/${hackathonId}/steps/2`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: {
        allowedProfiles: [ProfileType.STUDENT],
        teamSizeMin: 5,
        teamSizeMax: 2,
      },
    });
    expect(badSizes.status).toBe(400);

    // RG86 : submissionDeadline > endsAt refusé
    const badDates = await ctx.request(`/hackathons/${hackathonId}/steps/3`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: {
        ...validDates,
        submissionDeadline: isoOffset(30),
      },
    });
    expect(badDates.status).toBe(400);

    // Vérification SQL CHECK directe RG86 & trigger RG85 sans aucune traduction
    await expect(
      ctx.superDb.$executeRawUnsafe(
        `INSERT INTO "hackathons" ("id", "organization_id", "slug", "status", "primary_language", "location_mode", "allowed_profiles")
         VALUES ($1::uuid, $2::uuid, $3, 'PUBLISHED', 'FR', 'ONLINE', ARRAY['STUDENT']::"ProfileType"[])`,
        randomUUID(),
        orgId,
        `sql-rg86-${ctx.runId}`,
      ),
    ).rejects.toThrow();

    await expect(
      ctx.superDb.$executeRawUnsafe(
        `INSERT INTO "hackathons" (
           "id", "organization_id", "slug", "status", "primary_language", "location_mode", "allowed_profiles",
           "registration_opens_at", "registration_closes_at", "starts_at", "submission_deadline", "ends_at", "evaluation_starts_at", "evaluation_ends_at", "updated_at"
         ) VALUES (
           $1::uuid, $2::uuid, $3, 'PUBLISHED', 'FR', 'ONLINE', ARRAY['STUDENT']::"ProfileType"[],
           $4::timestamptz, $5::timestamptz, $6::timestamptz, $7::timestamptz, $8::timestamptz, $9::timestamptz, $10::timestamptz, NOW()
         )`,
        randomUUID(),
        orgId,
        `sql-rg85-${ctx.runId}`,
        validDates.registrationOpensAt,
        validDates.registrationClosesAt,
        validDates.startsAt,
        validDates.submissionDeadline,
        validDates.endsAt,
        validDates.evaluationStartsAt,
        validDates.evaluationEndsAt,
      ),
    ).rejects.toThrow(/RG85/);
  });

  it('RG20, RG72, RG56, RG88, RG26, RG32, RG33 : équipe, invitations, triggers & concurrence RG69/RG17', async () => {
    const admin = await ctx.createActiveUser({
      globalRole: GlobalRole.CLIENT_ADMIN,
      withTwoFactor: true,
    });
    const org = (
      await ctx.request<{ id: string }>('/organizations', {
        method: 'POST',
        cookie: admin.cookie,
        body: { name: `Org-Race-${ctx.runId}`, type: 'UNIVERSITY' },
      })
    ).data;

    const hackathon = (
      await ctx.request<{ id: string }>('/hackathons', {
        method: 'POST',
        cookie: admin.cookie,
        body: {
          organizationId: org.id,
          primaryLanguage: LanguageCode.FR,
          locationMode: LocationMode.HYBRID,
          location: 'Bobo-Dioulasso',
          translations: [
            {
              language: LanguageCode.FR,
              title: `Race-${ctx.runId}`,
              theme: 'CivicTech',
              description: 'Test concurrence places et règles équipe.',
            },
          ],
        },
      })
    ).data;

    await ctx.request(`/hackathons/${hackathon.id}/steps/2`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: {
        allowedProfiles: [ProfileType.STUDENT],
        teamSizeMin: 1,
        teamSizeMax: 2,
        maxTeams: 2,
      },
    });
    await ctx.request(`/hackathons/${hackathon.id}/steps/3`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: validDates,
    });
    await ctx.request(`/hackathons/${hackathon.id}/steps/4`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { translations: [{ language: LanguageCode.FR, rules: 'Règlement officiel.' }] },
    });
    await ctx.request(`/hackathons/${hackathon.id}/publish`, {
      method: 'POST',
      cookie: admin.cookie,
    });
    await ctx.request(`/hackathons/${hackathon.id}/phase`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { targetStatus: HackathonStatus.REGISTRATION_OPEN },
    });

    // RG69 & RG17 : 5 inscriptions simultanées pour maxTeams = 2 -> 2 REGISTERED + 3 WAITLISTED
    const contenders = await Promise.all(
      Array.from({ length: 5 }, () => ctx.createActiveUser({ profileType: ProfileType.STUDENT })),
    );
    const teams = await Promise.all(
      contenders.map((u, idx) =>
        ctx
          .request<{ id: string }>('/teams', {
            method: 'POST',
            cookie: u.cookie,
            body: { name: `Team-${ctx.runId}-${idx}` },
          })
          .then((r) => r.data),
      ),
    );

    const raceResults = await Promise.all(
      teams.map((t, idx) =>
        ctx.request<{ status: ParticipationStatus }>(`/hackathons/${hackathon.id}/participations`, {
          method: 'POST',
          cookie: contenders[idx].cookie,
          body: { teamId: t.id },
        }),
      ),
    );

    const statuses = raceResults.map((r) => r.data.status);
    expect(statuses.filter((s) => s === ParticipationStatus.REGISTERED)).toHaveLength(2);
    expect(statuses.filter((s) => s === ParticipationStatus.WAITLISTED)).toHaveLength(3);

    // RG26 : Double inscription de la même équipe refusée
    const dupTeamReg = await ctx.request(`/hackathons/${hackathon.id}/participations`, {
      method: 'POST',
      cookie: contenders[0].cookie,
      body: { teamId: teams[0].id },
    });
    expect([400, 409]).toContain(dupTeamReg.status);

    // RG56 & RG88 : Invitation maxUses = 1 sur Team[0], puis épuisement + refus RG32
    const inv = (
      await ctx.request<{ token: string }>(`/teams/${teams[0].id}/invitations`, {
        method: 'POST',
        cookie: contenders[0].cookie,
        body: {
          maxUses: 1,
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
      })
    ).data;

    // Contender[1] appartient déjà à teams[1] dans ce hackathon -> RG32 / RG88 refusé
    const rg32Reject = await ctx.request(`/invitations/${inv.token}/accept`, {
      method: 'POST',
      cookie: contenders[1].cookie,
    });
    expect([400, 409]).toContain(rg32Reject.status);

    // Un membre libre rejoint -> OK et passe l'invitation à EXHAUSTED (RG56)
    const freeJoiner = await ctx.createActiveUser({ profileType: ProfileType.STUDENT });
    const acceptOk = await ctx.request(`/invitations/${inv.token}/accept`, {
      method: 'POST',
      cookie: freeJoiner.cookie,
    });
    expect([200, 201]).toContain(acceptOk.status);

    const invInDb = await ctx.superDb.invitation.findUnique({ where: { tokenHash: ctx.cryptoService.hashToken(inv.token) } });
    expect(invInDb?.status).toBe('EXHAUSTED');

    // Second usage d'une invitation épuisée refusé (RG56)
    const secondUser = await ctx.createActiveUser({ profileType: ProfileType.STUDENT });
    const exhaustedReject = await ctx.request(`/invitations/${inv.token}/accept`, {
      method: 'POST',
      cookie: secondUser.cookie,
    });
    expect([400, 409]).toContain(exhaustedReject.status);

    // RG20 & RG72 : Le propriétaire ne peut pas partir sans transférer, puis transfert vers freeJoiner
    const ownerLeaveDenied = await ctx.request(`/teams/${teams[0].id}/leave`, {
      method: 'POST',
      cookie: contenders[0].cookie,
    });
    expect([400, 409]).toContain(ownerLeaveDenied.status);

    const transferOk = await ctx.request(`/teams/${teams[0].id}/transfer-owner`, {
      method: 'POST',
      cookie: contenders[0].cookie,
      body: { newOwnerUserId: freeJoiner.id },
    });
    expect([200, 201]).toContain(transferOk.status);

    // RG33 : Un jury/mentor du hackathon ne peut pas rejoindre une équipe participante (et inversement)
    const juryUser = await ctx.createActiveUser({ profileType: ProfileType.STUDENT });
    const assignJuryRes = await ctx.request(`/hackathons/${hackathon.id}/staff`, {
      method: 'PUT',
      cookie: admin.cookie,
      body: { userId: juryUser.id, role: HackathonMemberRole.JURY },
    });
    expect([200, 201]).toContain(assignJuryRes.status);

    // Contender[0] est déjà participant -> l'ajouter en JURY doit échouer (RG33)
    const participantToJury = await ctx.request(`/hackathons/${hackathon.id}/staff`, {
      method: 'PUT',
      cookie: admin.cookie,
      body: { userId: contenders[0].id, role: HackathonMemberRole.JURY },
    });
    expect([400, 409]).toContain(participantToJury.status);

    // JuryUser tente d'accepter une invitation dans une équipe participante -> refus RG33/RG88
    const inv2 = (
      await ctx.request<{ token: string }>(`/teams/${teams[1].id}/invitations`, {
        method: 'POST',
        cookie: contenders[1].cookie,
        body: { maxUses: 2, expiresAt: new Date(Date.now() + 86_400_000).toISOString() },
      })
    ).data;
    const juryJoinTeam = await ctx.request(`/invitations/${inv2.token}/accept`, {
      method: 'POST',
      cookie: juryUser.cookie,
    });
    expect([400, 403, 409]).toContain(juryJoinTeam.status);
  });

  it('RG53, RG66, RG65, RG48 & RG87 : Test d’intrusion Super-Admin RLS + Anti-escalade + Audit immuable', async () => {
    const admin = await ctx.createActiveUser({
      globalRole: GlobalRole.CLIENT_ADMIN,
      withTwoFactor: true,
    });
    const participant = await ctx.createActiveUser({ profileType: ProfileType.STUDENT });
    const superAdmin = await ctx.createActiveUser({
      globalRole: GlobalRole.SUPER_ADMIN,
      withTwoFactor: true,
    });

    const org = (
      await ctx.request<{ id: string }>('/organizations', {
        method: 'POST',
        cookie: admin.cookie,
        body: { name: `Org-Sec-${ctx.runId}`, type: 'COMPANY' },
      })
    ).data;

    // RG65 : Un membre sans hackathon.create ne peut ni créer un hackathon ni accorder des droits non détenus
    const delegate = await ctx.createActiveUser({ globalRole: GlobalRole.USER });
    const addDelegate = await ctx.request(`/organizations/${org.id}/members`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { userId: delegate.id, roleCode: 'ORG_MEMBER', permissionCodes: [] },
    });
    expect(addDelegate.status).toBe(201);

    const escalation = await ctx.request(`/organizations/${org.id}/members/${addDelegate.status === 201 ? (await ctx.superDb.organizationMember.findFirstOrThrow({ where: { organizationId: org.id, userId: delegate.id } })).id : ''}/permissions`, {
      method: 'PATCH',
      cookie: delegate.cookie,
      body: { permissionCodes: ['hackathon.create', 'organisation.members.manage'] },
    });
    expect(escalation.status).toBe(403);

    const hackathon = (
      await ctx.request<{ id: string }>('/hackathons', {
        method: 'POST',
        cookie: admin.cookie,
        body: {
          organizationId: org.id,
          primaryLanguage: LanguageCode.FR,
          locationMode: LocationMode.ONLINE,
          translations: [
            {
              language: LanguageCode.FR,
              title: `Sec-${ctx.runId}`,
              theme: 'Cybersécurité',
              description: 'Hackathon test intrusion RG53.',
            },
          ],
        },
      })
    ).data;

    await ctx.request(`/hackathons/${hackathon.id}/steps/2`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { allowedProfiles: [ProfileType.STUDENT] },
    });
    await ctx.request(`/hackathons/${hackathon.id}/steps/3`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: validDates,
    });
    await ctx.request(`/hackathons/${hackathon.id}/steps/4`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { translations: [{ language: LanguageCode.FR, rules: 'Confidentialité stricte.' }] },
    });
    await ctx.request(`/hackathons/${hackathon.id}/publish`, {
      method: 'POST',
      cookie: admin.cookie,
    });

    // RG87 / RG13 : Un hackathon publié ne peut pas être supprimé (brouillon uniquement)
    const delPublished = await ctx.request(`/hackathons/${hackathon.id}`, {
      method: 'DELETE',
      cookie: admin.cookie,
    });
    expect([400, 403, 409]).toContain(delPublished.status);

    await ctx.request(`/hackathons/${hackathon.id}/phase`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { targetStatus: HackathonStatus.REGISTRATION_OPEN },
    });

    const team = (
      await ctx.request<{ id: string }>('/teams', {
        method: 'POST',
        cookie: participant.cookie,
        body: { name: `SecretTeam-${ctx.runId}` },
      })
    ).data;

    const regRes = await ctx.request<{ id: string }>(`/hackathons/${hackathon.id}/participations`, {
      method: 'POST',
      cookie: participant.cookie,
      body: { teamId: team.id },
    });
    expect(regRes.status).toBe(201);
    const reg = regRes.data;

    await ctx.request(`/hackathons/${hackathon.id}/phase`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { targetStatus: HackathonStatus.IN_PROGRESS },
    });

    const project = (
      await ctx.request<{ id: string }>(`/participations/${reg.id}/project`, {
        method: 'PUT',
        cookie: participant.cookie,
        body: {
          title: 'Secret Zero-Day Vault',
          description: 'Projet strictement privé interdit au SUPER_ADMIN.',
        },
      })
    ).data;

    const submission = (
      await ctx.request<{ id: string }>(`/projects/${project.id}/submissions`, {
        method: 'POST',
        cookie: participant.cookie,
        body: {
          title: 'Version Secrète 1',
          description: 'Code source confidentiel soumis au jury uniquement.',
        },
      })
    ).data;
    expect(submission.id).toBeDefined();

    // RG66 : SUPER_ADMIN interdit de créer équipe ou participer
    const saTeam = await ctx.request('/teams', {
      method: 'POST',
      cookie: superAdmin.cookie,
      body: { name: `SA-Team-${ctx.runId}` },
    });
    expect(saTeam.status).toBe(403);

    // RG53 HTTP : SUPER_ADMIN refusé sur /projects/:id, autorisé uniquement sur les métadonnées
    const saReadProject = await ctx.request(`/projects/${project.id}`, {
      method: 'GET',
      cookie: superAdmin.cookie,
    });
    expect([403, 404]).toContain(saReadProject.status);

    const saMetadata = await ctx.request<Array<{ id: string; visibility: ProjectVisibility }>>(
      `/admin/moderation/projects-metadata?hackathonId=${hackathon.id}`,
      { method: 'GET', cookie: superAdmin.cookie },
    );
    expect(saMetadata.status).toBe(200);
    expect(saMetadata.data.some((m) => m.id === project.id)).toBe(true);

    // RG53 SQL INTRUSION TEST : même via requête SQL directe avec rôle SUPER_ADMIN, PostgreSQL FORCE RLS renvoie 0 ligne
    const rlsRows = await ctx.prisma.runWithRlsContext(
      { userId: superAdmin.id, globalRole: GlobalRole.SUPER_ADMIN },
      async (tx) => {
        const proj = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          `SELECT "id" FROM "projects" WHERE "id" = $1::uuid`,
          project.id,
        );
        const subs = await tx.$queryRawUnsafe<Array<{ id: string }>>(
          `SELECT "id" FROM "submissions" WHERE "project_id" = $1::uuid`,
          project.id,
        );
        return { proj, subs };
      },
    );
    expect(rlsRows.proj).toHaveLength(0);
    expect(rlsRows.subs).toHaveLength(0);

    // RG48 : Aucune suppression ou modification possible sur audit_logs via le rôle applicatif fasohack_app
    const latestAudit = await ctx.superDb.auditLog.findFirstOrThrow({
      orderBy: { createdAt: 'desc' },
    });
    await expect(
      ctx.prisma.runWithRlsContext(
        { userId: superAdmin.id, globalRole: GlobalRole.SUPER_ADMIN },
        async (tx) => tx.$executeRawUnsafe(`DELETE FROM "audit_logs" WHERE "id" = $1::uuid`, latestAudit.id),
      ),
    ).rejects.toThrow();
  });

  it('RG75, RG41, RG77, RG79 & RG52 : évaluation, quorum, égalités déterministes et publication A/B', async () => {
    const admin = await ctx.createActiveUser({
      globalRole: GlobalRole.CLIENT_ADMIN,
      withTwoFactor: true,
    });
    const juror1 = await ctx.createActiveUser();
    const juror2 = await ctx.createActiveUser();
    const teamsUsers = await Promise.all([
      ctx.createActiveUser({ profileType: ProfileType.STUDENT }),
      ctx.createActiveUser({ profileType: ProfileType.STUDENT }),
      ctx.createActiveUser({ profileType: ProfileType.STUDENT }),
    ]);

    const org = (
      await ctx.request<{ id: string }>('/organizations', {
        method: 'POST',
        cookie: admin.cookie,
        body: { name: `Org-Eval-${ctx.runId}`, type: 'OTHER' },
      })
    ).data;
    const h = (
      await ctx.request<{ id: string }>('/hackathons', {
        method: 'POST',
        cookie: admin.cookie,
        body: {
          organizationId: org.id,
          primaryLanguage: LanguageCode.FR,
          locationMode: LocationMode.ONSITE,
          location: 'Ouagadougou',
          translations: [
            {
              language: LanguageCode.FR,
              title: `Eval-${ctx.runId}`,
              theme: 'FinTech',
              description: 'Vérification RG75/RG41/RG77/RG79/RG52.',
            },
          ],
        },
      })
    ).data;

    await ctx.request(`/hackathons/${h.id}/steps/2`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { allowedProfiles: [ProfileType.STUDENT] },
    });
    await ctx.request(`/hackathons/${h.id}/steps/3`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: validDates,
    });
    await ctx.request(`/hackathons/${h.id}/steps/4`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { translations: [{ language: LanguageCode.FR, rules: 'Barème 0..10.' }] },
    });
    await ctx.request(`/hackathons/${h.id}/staff`, {
      method: 'PUT',
      cookie: admin.cookie,
      body: { userId: juror1.id, role: HackathonMemberRole.JURY },
    });
    await ctx.request(`/hackathons/${h.id}/staff`, {
      method: 'PUT',
      cookie: admin.cookie,
      body: { userId: juror2.id, role: HackathonMemberRole.JURY },
    });
    await ctx.request(`/hackathons/${h.id}/evaluation/config`, {
      method: 'PUT',
      cookie: admin.cookie,
      body: {
        juryQuorum: 2,
        juryAssignmentMode: JuryAssignmentMode.ALL,
        criteria: [
          {
            weightPercent: 60,
            tieBreakerOrder: 1,
            translations: [{ language: LanguageCode.FR, label: 'Impact' }],
          },
          {
            weightPercent: 40,
            tieBreakerOrder: 2,
            translations: [{ language: LanguageCode.FR, label: 'Technique' }],
          },
        ],
      },
    });
    await ctx.request(`/hackathons/${h.id}/prizes`, {
      method: 'PUT',
      cookie: admin.cookie,
      body: {
        prizes: [
          {
            rankMin: 1,
            rankMax: 1,
            isSpecial: false,
            maxWinners: 2,
            translations: [{ language: LanguageCode.FR, title: 'Premier Prix' }],
          },
        ],
      },
    });

    await ctx.request(`/hackathons/${h.id}/publish`, { method: 'POST', cookie: admin.cookie });
    await ctx.request(`/hackathons/${h.id}/phase`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { targetStatus: HackathonStatus.REGISTRATION_OPEN },
    });

    const participations: Array<{ id: string }> = [];
    for (let i = 0; i < 3; i += 1) {
      const t = (
        await ctx.request<{ id: string }>('/teams', {
          method: 'POST',
          cookie: teamsUsers[i].cookie,
          body: { name: `EvalTeam-${ctx.runId}-${i}` },
        })
      ).data;
      const pRes = await ctx.request<{ id: string }>(`/hackathons/${h.id}/participations`, {
        method: 'POST',
        cookie: teamsUsers[i].cookie,
        body: { teamId: t.id },
      });
      expect(pRes.status).toBe(201);
      participations.push(pRes.data);
    }

    await ctx.request(`/hackathons/${h.id}/phase`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { targetStatus: HackathonStatus.IN_PROGRESS },
    });

    const submissions: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const proj = (
        await ctx.request<{ id: string }>(`/participations/${participations[i].id}/project`, {
          method: 'PUT',
          cookie: teamsUsers[i].cookie,
          body: { title: `Projet ${i}`, description: 'Description complète de test.' },
        })
      ).data;
      const subRes = await ctx.request<{ id: string }>(`/projects/${proj.id}/submissions`, {
        method: 'POST',
        cookie: teamsUsers[i].cookie,
        body: { title: `Soumission ${i}`, description: 'Version finale soumise.' },
      });
      expect(subRes.status).toBe(201);
      submissions.push(subRes.data.id);
    }

    await ctx.request(`/hackathons/${h.id}/phase`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { targetStatus: HackathonStatus.EVALUATION },
    });

    const criteria = await ctx.superDb.evaluationCriterion.findMany({
      where: { hackathonId: h.id },
      orderBy: { weightPercent: 'desc' },
    });

    // RG75 : note 11 refusée
    const invalidScore = await ctx.request(`/hackathons/${h.id}/submissions/${submissions[0]}/scores`, {
      method: 'POST',
      cookie: juror1.cookie,
      body: { criterionId: criteria[0].id, score: 11, finalize: true },
    });
    expect(invalidScore.status).toBe(400);

    // Juror1 note les 3 soumissions -> quorum (2) pas encore atteint -> closeEvaluation refusé (RG77)
    for (let i = 0; i < 3; i += 1) {
      const s1 = i < 2 ? 9 : 6;
      const s2 = i < 2 ? 8 : 5;
      await ctx.request(`/hackathons/${h.id}/submissions/${submissions[i]}/scores`, {
        method: 'POST',
        cookie: juror1.cookie,
        body: { criterionId: criteria[0].id, score: s1, finalize: true },
      });
      await ctx.request(`/hackathons/${h.id}/submissions/${submissions[i]}/scores`, {
        method: 'POST',
        cookie: juror1.cookie,
        body: { criterionId: criteria[1].id, score: s2, finalize: true },
      });
    }

    // RG41 : duplication SQL (juré, soumission, critère) refusée par contrainte d'unicité
    const juror1Member = await ctx.superDb.hackathonMember.findFirstOrThrow({
      where: { hackathonId: h.id, userId: juror1.id },
    });
    await expect(
      ctx.superDb.evaluation.create({
        data: {
          submissionId: submissions[0],
          juryMemberId: juror1Member.id,
          criterionId: criteria[0].id,
          score: 5,
        },
      }),
    ).rejects.toThrow();

    const underQuorumClose = await ctx.request(`/hackathons/${h.id}/evaluation/close`, {
      method: 'POST',
      cookie: admin.cookie,
    });
    expect([400, 409]).toContain(underQuorumClose.status);

    // Juror2 complète toutes les notes -> équipes 0 et 1 ex-aequo (9 / 8), équipe 2 à (6 / 5)
    for (let i = 0; i < 3; i += 1) {
      const s1 = i < 2 ? 9 : 6;
      const s2 = i < 2 ? 8 : 5;
      await ctx.request(`/hackathons/${h.id}/submissions/${submissions[i]}/scores`, {
        method: 'POST',
        cookie: juror2.cookie,
        body: { criterionId: criteria[0].id, score: s1, finalize: true },
      });
      await ctx.request(`/hackathons/${h.id}/submissions/${submissions[i]}/scores`, {
        method: 'POST',
        cookie: juror2.cookie,
        body: { criterionId: criteria[1].id, score: s2, finalize: true },
      });
    }

    const closeOk = await ctx.request(`/hackathons/${h.id}/evaluation/close`, {
      method: 'POST',
      cookie: admin.cookie,
    });
    expect([200, 201]).toContain(closeOk.status);

    // RG79 : vérifier les rangs déterministes 1, 1, 3 via le moteur de classement
    const previewRes = await ctx.request<Array<{ rank: number }> | { ranking?: Array<{ rank: number }>; rankings?: Array<{ rank: number }> }>(
      `/hackathons/${h.id}/evaluation/ranking-preview`,
      { method: "GET", cookie: admin.cookie },
    );
    expect(previewRes.status).toBe(200);
    const previewRows = Array.isArray(previewRes.data)
      ? previewRes.data
      : (previewRes.data.ranking ?? previewRes.data.rankings ?? []);
    expect(previewRows.map((r) => r.rank)).toEqual([1, 1, 3]);

    // RG52 : publier niveau (b) avant niveau (a) refusé
    const totpCode = authenticator.generate(admin.totpSecret!);
    const levelBBeforeA = await ctx.request(`/hackathons/${h.id}/results/publish-details`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { confirmPublication: true, totpCode },
    });
    expect([400, 409]).toContain(levelBBeforeA.status);

    const publishA = await ctx.request(`/hackathons/${h.id}/results/publish`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { confirmPublication: true, totpCode: authenticator.generate(admin.totpSecret!) },
    });
    expect([200, 201]).toContain(publishA.status);
  });
});
