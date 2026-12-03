'use client';

import React, { useEffect, useState } from 'react';
import { formatOuagadougouDate } from '@fasohack/i18n';
import {
  HACKATHON_PERMISSIONS,
  HackathonManageDetail,
  HackathonMemberRole,
  HackathonPhaseInput,
  HackathonResourceInput,
  HackathonSponsorInput,
  HackathonStatus,
  JuryAssignmentMode,
  LanguageCode,
  LocationMode,
  OrganizationSummary,
  ParticipationItem,
  PrizeInput,
  ProfileType,
  UserLookupResult,
  sanitizePlainText,
  sanitizeSafeUrl,
} from '@fasohack/shared';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner, StatusBadge } from '../ui/primitives';

function toOuagaInput(iso?: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 16);
}

function fromOuagaInput(val: string): string {
  return new Date(`${val}:00.000Z`).toISOString();
}

export function HackathonWizard({
  orgs,
  selectedOrgId,
  detail,
  participations,
  onHackathonCreated,
  onReloadDetail,
}: {
  orgs: OrganizationSummary[];
  selectedOrgId: string;
  detail: HackathonManageDetail | null;
  participations: ParticipationItem[];
  onHackathonCreated: (id: string) => Promise<void>;
  onReloadDetail: (id: string) => Promise<void>;
}) {
  const { locale, dict } = useApp();
  const [step, setStep] = useState<number>(1);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Étape 1 : Infos générales & bilinguisme (FR / EN)
  const [orgId, setOrgId] = useState(selectedOrgId);
  const [primaryLanguage, setPrimaryLanguage] = useState<LanguageCode>(LanguageCode.FR);
  const [locationMode, setLocationMode] = useState<LocationMode>(LocationMode.HYBRID);
  const [location, setLocation] = useState('Ouagadougou');
  const [bannerUrl, setBannerUrl] = useState('');
  const [titleFr, setTitleFr] = useState('');
  const [themeFr, setThemeFr] = useState('');
  const [descFr, setDescFr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [themeEn, setThemeEn] = useState('');
  const [descEn, setDescEn] = useState('');

  // Étape 2 : Participants
  const [allowedProfiles, setAllowedProfiles] = useState<ProfileType[]>([
    ProfileType.STUDENT,
    ProfileType.SELF_TAUGHT,
    ProfileType.STARTUP,
  ]);
  const [teamSizeMin, setTeamSizeMin] = useState('1');
  const [teamSizeMax, setTeamSizeMax] = useState('5');
  const [maxTeams, setMaxTeams] = useState('');

  // Étape 3 : 7 dates RG86 + phases personnalisées
  const [regOpen, setRegOpen] = useState('');
  const [regClose, setRegClose] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [subDeadline, setSubDeadline] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [evalStart, setEvalStart] = useState('');
  const [evalEnd, setEvalEnd] = useState('');
  const [phases, setPhases] = useState<Array<{ nameFr: string; nameEn: string; startsAt: string; endsAt: string }>>([]);

  // Étape 4 : Règlement, FAQ, Sponsors, Ressources
  const [rulesFr, setRulesFr] = useState('Règlement officiel du hackathon.');
  const [faqFr, setFaqFr] = useState('');
  const [rulesEn, setRulesEn] = useState('');
  const [faqEn, setFaqEn] = useState('');
  const [sponsors, setSponsors] = useState<HackathonSponsorInput[]>([]);
  const [resources, setResources] = useState<Array<{ titleFr: string; externalUrl: string; descriptionFr: string }>>([]);

  // Étape 5 : Staff & Permissions RG65
  const [staffEmail, setStaffEmail] = useState('');
  const [staffCandidate, setStaffCandidate] = useState<UserLookupResult | null>(null);
  const [staffRole, setStaffRole] = useState<HackathonMemberRole>(HackathonMemberRole.JURY);
  const [staffPerms, setStaffPerms] = useState<string[]>([]);

  // Étape 6 : Critères, Quorum, Affectation & Prix
  const [juryQuorum, setJuryQuorum] = useState(2);
  const [juryAssignmentMode, setJuryAssignmentMode] = useState<JuryAssignmentMode>(JuryAssignmentMode.ALL);
  const [criteria, setCriteria] = useState<Array<{ labelFr: string; labelEn: string; weightPercent: number; tieBreakerOrder: number }>>([
    { labelFr: 'Innovation', labelEn: 'Innovation', weightPercent: 50, tieBreakerOrder: 1 },
    { labelFr: 'Exécution technique', labelEn: 'Technical execution', weightPercent: 50, tieBreakerOrder: 2 },
  ]);
  const [prizes, setPrizes] = useState<Array<{ titleFr: string; rewardFr: string; rankMin: number; rankMax: number; isSpecial: boolean; maxWinners: number }>>([
    { titleFr: '1er Prix National', rewardFr: '1 500 000 FCFA', rankMin: 1, rankMax: 1, isSpecial: false, maxWinners: 1 },
  ]);
  const [assignJuryMemberId, setAssignJuryMemberId] = useState('');
  const [assignParticipationId, setAssignParticipationId] = useState('');

  // Étape 7 : Annulation RG71
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    if (!detail) {
      setOrgId((prev) => prev || selectedOrgId);
      return;
    }
    setPrimaryLanguage(detail.primaryLanguage);
    setLocationMode(detail.locationMode);
    setLocation(detail.location ?? '');
    setBannerUrl(detail.bannerUrl ?? '');

    const trFr = detail.translations?.find((t) => t.language === LanguageCode.FR);
    const trEn = detail.translations?.find((t) => t.language === LanguageCode.EN);
    setTitleFr(trFr?.title ?? '');
    setThemeFr(trFr?.theme ?? '');
    setDescFr(trFr?.description ?? '');
    setRulesFr(trFr?.rules ?? '');
    setFaqFr(trFr?.faq ?? '');

    setTitleEn(trEn?.title ?? '');
    setThemeEn(trEn?.theme ?? '');
    setDescEn(trEn?.description ?? '');
    setRulesEn(trEn?.rules ?? '');
    setFaqEn(trEn?.faq ?? '');

    setAllowedProfiles(detail.allowedProfiles.length ? detail.allowedProfiles : [ProfileType.STUDENT]);
    setTeamSizeMin(detail.teamSizeMin ? String(detail.teamSizeMin) : '');
    setTeamSizeMax(detail.teamSizeMax ? String(detail.teamSizeMax) : '');
    setMaxTeams(detail.maxTeams ? String(detail.maxTeams) : '');

    setRegOpen(toOuagaInput(detail.registrationOpensAt));
    setRegClose(toOuagaInput(detail.registrationClosesAt));
    setStartsAt(toOuagaInput(detail.startsAt));
    setSubDeadline(toOuagaInput(detail.submissionDeadline));
    setEndsAt(toOuagaInput(detail.endsAt));
    setEvalStart(toOuagaInput(detail.evaluationStartsAt));
    setEvalEnd(toOuagaInput(detail.evaluationEndsAt));

    setPhases(
      detail.phases.map((ph) => ({
        nameFr: ph.translations.find((t) => t.language === LanguageCode.FR)?.name ?? ph.translations[0]?.name ?? '',
        nameEn: ph.translations.find((t) => t.language === LanguageCode.EN)?.name ?? '',
        startsAt: toOuagaInput(ph.startsAt),
        endsAt: toOuagaInput(ph.endsAt),
      })),
    );

    setSponsors(
      (detail.sponsors ?? []).map((s, idx) => ({
        name: s.name,
        logoUrl: s.logoUrl ?? undefined,
        websiteUrl: s.websiteUrl ?? undefined,
        tier: s.tier ?? undefined,
        displayOrder: idx + 1,
      })),
    );
    setResources(
      (detail.resources ?? []).map((r) => ({
        titleFr: r.translations[0]?.title ?? '',
        descriptionFr: r.translations[0]?.description ?? '',
        externalUrl: r.externalUrl ?? '',
      })),
    );

    setJuryQuorum(detail.juryQuorum);
    setJuryAssignmentMode(detail.juryAssignmentMode);
    if (detail.criteria.length > 0) {
      setCriteria(
        detail.criteria.map((c) => ({
          labelFr: c.translations.find((t) => t.language === LanguageCode.FR)?.label ?? c.translations[0]?.label ?? '',
          labelEn: c.translations.find((t) => t.language === LanguageCode.EN)?.label ?? '',
          weightPercent: c.weightPercent,
          tieBreakerOrder: c.tieBreakerOrder,
        })),
      );
    }
    if (detail.prizes && detail.prizes.length > 0) {
      setPrizes(
        detail.prizes.map((p) => ({
          titleFr: p.translations.find((t) => t.language === LanguageCode.FR)?.title ?? p.translations[0]?.title ?? '',
          rewardFr: p.translations[0]?.reward ?? '',
          rankMin: p.rankMin ?? 1,
          rankMax: p.rankMax ?? 1,
          isSpecial: p.isSpecial,
          maxWinners: p.maxWinners,
        })),
      );
    }
  }, [detail, selectedOrgId]);

  const saveStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const safeBanner = bannerUrl.trim() ? sanitizeSafeUrl(bannerUrl) : null;
    if (bannerUrl.trim() && !safeBanner) {
      setFeedback({ kind: 'error', text: 'URL de bannière invalide (http:// ou https://).' });
      return;
    }

    const translations = [];
    if (titleFr.trim()) {
      translations.push({
        language: LanguageCode.FR,
        title: sanitizePlainText(titleFr),
        theme: sanitizePlainText(themeFr),
        description: sanitizePlainText(descFr),
      });
    }
    if (titleEn.trim()) {
      translations.push({
        language: LanguageCode.EN,
        title: sanitizePlainText(titleEn),
        theme: sanitizePlainText(themeEn || themeFr),
        description: sanitizePlainText(descEn || descFr),
      });
    }
    if (translations.length === 0) {
      setFeedback({ kind: 'error', text: 'RG85 : au moins une langue complète (FR ou EN) est obligatoire.' });
      return;
    }

    try {
      if (!detail) {
        const created = await sdk.hackathons.create({
          organizationId: orgId || selectedOrgId,
          primaryLanguage,
          locationMode,
          location: sanitizePlainText(location) || undefined,
          bannerUrl: safeBanner ?? undefined,
          translations,
        });
        await onHackathonCreated(created.id);
        setFeedback({ kind: 'success', text: `Brouillon créé (${created.slug}).` });
      } else {
        await sdk.hackathons.updateStep1(detail.id, {
          primaryLanguage,
          locationMode,
          location: sanitizePlainText(location) || undefined,
          bannerUrl: safeBanner ?? undefined,
          translations,
        });
        await onReloadDetail(detail.id);
        setFeedback({ kind: 'success', text: dict.common.savedSuccess });
      }
      setStep(2);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const saveStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setFeedback(null);
    try {
      await sdk.hackathons.updateStep2(detail.id, {
        allowedProfiles,
        teamSizeMin: teamSizeMin ? Number(teamSizeMin) : null,
        teamSizeMax: teamSizeMax ? Number(teamSizeMax) : null,
        maxTeams: maxTeams ? Number(maxTeams) : null,
      });
      await onReloadDetail(detail.id);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
      setStep(3);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const saveStep3 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setFeedback(null);
    try {
      const phaseInputs: HackathonPhaseInput[] = phases.map((ph, idx) => ({
        order: idx + 1,
        startsAt: fromOuagaInput(ph.startsAt),
        endsAt: fromOuagaInput(ph.endsAt),
        translations: [
          { language: LanguageCode.FR, name: sanitizePlainText(ph.nameFr) },
          ...(ph.nameEn.trim() ? [{ language: LanguageCode.EN, name: sanitizePlainText(ph.nameEn) }] : []),
        ],
      }));

      await sdk.hackathons.updateStep3(detail.id, {
        registrationOpensAt: fromOuagaInput(regOpen),
        registrationClosesAt: fromOuagaInput(regClose),
        startsAt: fromOuagaInput(startsAt),
        submissionDeadline: fromOuagaInput(subDeadline),
        endsAt: fromOuagaInput(endsAt),
        evaluationStartsAt: fromOuagaInput(evalStart),
        evaluationEndsAt: fromOuagaInput(evalEnd),
        phases: phaseInputs,
      });
      await onReloadDetail(detail.id);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
      setStep(4);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const saveStep4 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setFeedback(null);

    const safeSponsors: HackathonSponsorInput[] = [];
    for (let i = 0; i < sponsors.length; i += 1) {
      const sp = sponsors[i];
      const logo = sp.logoUrl?.trim() ? sanitizeSafeUrl(sp.logoUrl) : undefined;
      const web = sp.websiteUrl?.trim() ? sanitizeSafeUrl(sp.websiteUrl) : undefined;
      if ((sp.logoUrl?.trim() && !logo) || (sp.websiteUrl?.trim() && !web)) {
        setFeedback({ kind: 'error', text: `URL invalide pour le sponsor "${sp.name}".` });
        return;
      }
      safeSponsors.push({
        name: sanitizePlainText(sp.name),
        tier: sp.tier ? sanitizePlainText(sp.tier) : undefined,
        logoUrl: logo ?? undefined,
        websiteUrl: web ?? undefined,
        displayOrder: i + 1,
      });
    }

    const safeResources: HackathonResourceInput[] = [];
    for (const r of resources) {
      const ext = r.externalUrl.trim() ? sanitizeSafeUrl(r.externalUrl) : undefined;
      if (r.externalUrl.trim() && !ext) {
        setFeedback({ kind: 'error', text: `URL ressource invalide (${r.titleFr}).` });
        return;
      }
      safeResources.push({
        externalUrl: ext ?? undefined,
        translations: [{ language: LanguageCode.FR, title: sanitizePlainText(r.titleFr), description: sanitizePlainText(r.descriptionFr) || undefined }],
      });
    }

    const rulesTranslations = [];
    if (rulesFr.trim()) {
      rulesTranslations.push({ language: LanguageCode.FR, rules: sanitizePlainText(rulesFr), faq: sanitizePlainText(faqFr) || undefined });
    }
    if (rulesEn.trim()) {
      rulesTranslations.push({ language: LanguageCode.EN, rules: sanitizePlainText(rulesEn), faq: sanitizePlainText(faqEn) || undefined });
    }

    try {
      await sdk.hackathons.updateStep4(detail.id, {
        translations: rulesTranslations,
        sponsors: safeSponsors,
        resources: safeResources,
      });
      await onReloadDetail(detail.id);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
      setStep(5);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const saveStep6 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setFeedback(null);
    const totalWeight = criteria.reduce((sum, c) => sum + Number(c.weightPercent), 0);
    if (totalWeight !== 100) {
      setFeedback({ kind: 'error', text: `HAC-06 : la somme des pondérations vaut ${totalWeight} % (100 % requis).` });
      return;
    }

    try {
      await sdk.evaluation.upsertConfig(detail.id, {
        juryQuorum: Number(juryQuorum),
        juryAssignmentMode,
        criteria: criteria.map((c) => ({
          weightPercent: Number(c.weightPercent),
          tieBreakerOrder: Number(c.tieBreakerOrder),
          translations: [
            { language: LanguageCode.FR, label: sanitizePlainText(c.labelFr) },
            ...(c.labelEn.trim() ? [{ language: LanguageCode.EN, label: sanitizePlainText(c.labelEn) }] : []),
          ],
        })),
      });

      if (prizes.length > 0) {
        const prizeInputs: PrizeInput[] = prizes.map((p) => ({
          rankMin: p.isSpecial ? undefined : Number(p.rankMin),
          rankMax: p.isSpecial ? undefined : Number(p.rankMax),
          isSpecial: p.isSpecial,
          maxWinners: Number(p.maxWinners),
          translations: [
            {
              language: LanguageCode.FR,
              title: sanitizePlainText(p.titleFr),
              reward: sanitizePlainText(p.rewardFr) || undefined,
            },
          ],
        }));
        await sdk.evaluation.upsertPrizes(detail.id, prizeInputs);
      }

      await onReloadDetail(detail.id);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
      setStep(7);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const stepsLabels = [
    dict.wizard.step1,
    dict.wizard.step2,
    dict.wizard.step3,
    dict.wizard.step4,
    dict.wizard.step5,
    dict.wizard.step6,
    dict.wizard.step7,
  ];

  const juryMembers = detail?.members.filter((m) => m.role === HackathonMemberRole.JURY) ?? [];
  const weightSum = criteria.reduce((sum, c) => sum + Number(c.weightPercent), 0);
  const myHackPerms = detail?.myPermissions ?? [];

  return (
    <Card
      title={dict.wizard.title}
      subtitle={detail ? `${detail.slug} — ${dict.enums.hackathonStatus[detail.status] ?? detail.status}` : 'Nouveau brouillon'}
    >
      <div className="space-y-5 text-sm">
        <nav aria-label="Étapes de création" className="flex flex-wrap gap-1.5 border-b pb-3">
          {stepsLabels.map((label, idx) => {
            const num = idx + 1;
            const disabled = num > 1 && !detail;
            return (
              <button
                key={label}
                type="button"
                disabled={disabled}
                onClick={() => setStep(num)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  step === num
                    ? 'bg-emerald-700 text-white'
                    : 'border bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

        {step === 1 && (
          <form onSubmit={saveStep1} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="wiz-org" className="block text-xs font-semibold mb-1">Organisation</label>
                <select id="wiz-org" required disabled={Boolean(detail)} value={detail?.organization?.id ?? (orgId || selectedOrgId)} onChange={(e) => setOrgId(e.target.value)} className="w-full rounded-md border px-3 py-1.5 bg-white">
                  <option value="">-- Choisir --</option>
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="wiz-lang" className="block text-xs font-semibold mb-1">Langue principale (RG85)</label>
                <select id="wiz-lang" value={primaryLanguage} onChange={(e) => setPrimaryLanguage(e.target.value as LanguageCode)} className="w-full rounded-md border px-3 py-1.5 bg-white">
                  <option value={LanguageCode.FR}>Français</option>
                  <option value={LanguageCode.EN}>English</option>
                </select>
              </div>
              <div>
                <label htmlFor="wiz-mode" className="block text-xs font-semibold mb-1">Format</label>
                <select id="wiz-mode" value={locationMode} onChange={(e) => setLocationMode(e.target.value as LocationMode)} className="w-full rounded-md border px-3 py-1.5 bg-white">
                  {Object.values(LocationMode).map((m) => <option key={m} value={m}>{dict.enums.locationMode[m]}</option>)}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input type="text" aria-label="Lieu" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Lieu (ex: Ouagadougou)" className="rounded-md border px-3 py-1.5" />
              <input type="url" aria-label="URL bannière" value={bannerUrl} onChange={(e) => setBannerUrl(e.target.value)} placeholder="URL bannière (https://...)" className="rounded-md border px-3 py-1.5" />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 rounded-lg border p-3">
                <p className="text-xs font-bold text-slate-700">Contenu Français</p>
                <input type="text" required={primaryLanguage === LanguageCode.FR} value={titleFr} onChange={(e) => setTitleFr(e.target.value)} placeholder="Titre (FR)" className="w-full rounded border px-2.5 py-1.5" />
                <input type="text" required={primaryLanguage === LanguageCode.FR} value={themeFr} onChange={(e) => setThemeFr(e.target.value)} placeholder="Thème (FR)" className="w-full rounded border px-2.5 py-1.5" />
                <textarea rows={3} required={primaryLanguage === LanguageCode.FR} value={descFr} onChange={(e) => setDescFr(e.target.value)} placeholder="Description (FR)" className="w-full rounded border px-2.5 py-1.5" />
              </div>
              <div className="space-y-2 rounded-lg border p-3">
                <p className="text-xs font-bold text-slate-700">English Content (optional fallback RG85)</p>
                <input type="text" required={primaryLanguage === LanguageCode.EN} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Title (EN)" className="w-full rounded border px-2.5 py-1.5" />
                <input type="text" value={themeEn} onChange={(e) => setThemeEn(e.target.value)} placeholder="Theme (EN)" className="w-full rounded border px-2.5 py-1.5" />
                <textarea rows={3} value={descEn} onChange={(e) => setDescEn(e.target.value)} placeholder="Description (EN)" className="w-full rounded border px-2.5 py-1.5" />
              </div>
            </div>
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
              {detail ? dict.wizard.saveStep : 'Créer le brouillon & continuer'}
            </button>
          </form>
        )}

        {step === 2 && detail && (
          <form onSubmit={saveStep2} className="space-y-4">
            <div>
              <p className="text-xs font-bold text-slate-700 mb-2">Profils admis (RG15)</p>
              <div className="flex flex-wrap gap-4 text-xs">
                {Object.values(ProfileType).map((p) => (
                  <label key={p} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={allowedProfiles.includes(p)}
                      onChange={(e) =>
                        setAllowedProfiles((prev) =>
                          e.target.checked ? [...prev, p] : prev.filter((x) => x !== p),
                        )
                      }
                    />
                    <span>{dict.enums.profileType[p]}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="wiz-tmin" className="block text-xs font-semibold mb-1">Taille min équipe (RG16)</label>
                <input id="wiz-tmin" type="number" min={1} max={20} value={teamSizeMin} onChange={(e) => setTeamSizeMin(e.target.value)} className="w-full rounded border px-3 py-1.5" />
              </div>
              <div>
                <label htmlFor="wiz-tmax" className="block text-xs font-semibold mb-1">Taille max équipe</label>
                <input id="wiz-tmax" type="number" min={1} max={20} value={teamSizeMax} onChange={(e) => setTeamSizeMax(e.target.value)} className="w-full rounded border px-3 py-1.5" />
              </div>
              <div>
                <label htmlFor="wiz-mteams" className="block text-xs font-semibold mb-1">Nombre max de places (équipes, RG69)</label>
                <input id="wiz-mteams" type="number" min={1} max={5000} value={maxTeams} onChange={(e) => setMaxTeams(e.target.value)} placeholder="Illimité" className="w-full rounded border px-3 py-1.5" />
              </div>
            </div>
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
              {dict.wizard.saveStep}
            </button>
          </form>
        )}

        {step === 3 && detail && (
          <form onSubmit={saveStep3} className="space-y-4">
            <p className="text-xs text-slate-600">Toutes les dates sont saisies en {dict.brand.timezoneLabel} (RG86).</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              {[
                ['1. Ouverture inscriptions', regOpen, setRegOpen],
                ['2. Clôture inscriptions', regClose, setRegClose],
                ['3. Début compétition', startsAt, setStartsAt],
                ['4. Échéance soumission', subDeadline, setSubDeadline],
                ['5. Fin compétition', endsAt, setEndsAt],
                ['6. Début évaluation', evalStart, setEvalStart],
                ['7. Fin évaluation', evalEnd, setEvalEnd],
              ].map(([lbl, val, setter]) => (
                <div key={String(lbl)}>
                  <label className="block font-semibold mb-1">{String(lbl)}</label>
                  <input
                    type="datetime-local"
                    required
                    value={String(val)}
                    onChange={(e) => (setter as React.Dispatch<React.SetStateAction<string>>)(e.target.value)}
                    className="w-full rounded border px-2 py-1.5"
                  />
                </div>
              ))}
            </div>

            <div className="border-t pt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-bold text-slate-800">Phases & Jalons détaillés (PHASE_HACKATHON)</p>
                <button
                  type="button"
                  onClick={() => setPhases((prev) => [...prev, { nameFr: '', nameEn: '', startsAt: startsAt, endsAt: endsAt }])}
                  className="rounded border px-2.5 py-1 font-semibold"
                >
                  + Ajouter une phase
                </button>
              </div>
              {phases.map((ph, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-5 items-center rounded border p-2">
                  <input type="text" required value={ph.nameFr} onChange={(e) => setPhases((prev) => prev.map((x, i) => i === idx ? { ...x, nameFr: e.target.value } : x))} placeholder="Nom (FR)" className="rounded border px-2 py-1" />
                  <input type="text" value={ph.nameEn} onChange={(e) => setPhases((prev) => prev.map((x, i) => i === idx ? { ...x, nameEn: e.target.value } : x))} placeholder="Name (EN)" className="rounded border px-2 py-1" />
                  <input type="datetime-local" required value={ph.startsAt} onChange={(e) => setPhases((prev) => prev.map((x, i) => i === idx ? { ...x, startsAt: e.target.value } : x))} className="rounded border px-2 py-1" />
                  <input type="datetime-local" required value={ph.endsAt} onChange={(e) => setPhases((prev) => prev.map((x, i) => i === idx ? { ...x, endsAt: e.target.value } : x))} className="rounded border px-2 py-1" />
                  <button type="button" onClick={() => setPhases((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-700 underline">
                    Retirer
                  </button>
                </div>
              ))}
            </div>
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
              {dict.wizard.saveStep}
            </button>
          </form>
        )}

        {step === 4 && detail && (
          <form onSubmit={saveStep4} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="block text-xs font-bold">Règlement & FAQ (Français)</label>
                <textarea rows={4} required={primaryLanguage === LanguageCode.FR} value={rulesFr} onChange={(e) => setRulesFr(e.target.value)} placeholder="Règlement FR" className="w-full rounded border px-3 py-2" />
                <textarea rows={2} value={faqFr} onChange={(e) => setFaqFr(e.target.value)} placeholder="FAQ FR (optionnelle)" className="w-full rounded border px-3 py-2" />
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-bold">Rules & FAQ (English)</label>
                <textarea rows={4} value={rulesEn} onChange={(e) => setRulesEn(e.target.value)} placeholder="Rules EN (optional)" className="w-full rounded border px-3 py-2" />
                <textarea rows={2} value={faqEn} onChange={(e) => setFaqEn(e.target.value)} placeholder="FAQ EN (optional)" className="w-full rounded border px-3 py-2" />
              </div>
            </div>

            <div className="border-t pt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-bold text-slate-800">Sponsors</p>
                <button type="button" onClick={() => setSponsors((prev) => [...prev, { name: '', tier: 'Or', websiteUrl: '', logoUrl: '' }])} className="rounded border px-2.5 py-1 font-semibold">
                  + Ajouter un sponsor
                </button>
              </div>
              {sponsors.map((sp, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-5 items-center rounded border p-2">
                  <input type="text" required value={sp.name} onChange={(e) => setSponsors((prev) => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} placeholder="Nom" className="rounded border px-2 py-1" />
                  <input type="text" value={sp.tier ?? ''} onChange={(e) => setSponsors((prev) => prev.map((x, i) => i === idx ? { ...x, tier: e.target.value } : x))} placeholder="Niveau (Or/Argent)" className="rounded border px-2 py-1" />
                  <input type="url" value={sp.websiteUrl ?? ''} onChange={(e) => setSponsors((prev) => prev.map((x, i) => i === idx ? { ...x, websiteUrl: e.target.value } : x))} placeholder="Site https://..." className="rounded border px-2 py-1" />
                  <input type="url" value={sp.logoUrl ?? ''} onChange={(e) => setSponsors((prev) => prev.map((x, i) => i === idx ? { ...x, logoUrl: e.target.value } : x))} placeholder="Logo https://..." className="rounded border px-2 py-1" />
                  <button type="button" onClick={() => setSponsors((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-700 underline">Retirer</button>
                </div>
              ))}
            </div>

            <div className="border-t pt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-bold text-slate-800">Ressources & Jeux de données</p>
                <button type="button" onClick={() => setResources((prev) => [...prev, { titleFr: '', externalUrl: '', descriptionFr: '' }])} className="rounded border px-2.5 py-1 font-semibold">
                  + Ajouter une ressource
                </button>
              </div>
              {resources.map((r, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-4 items-center rounded border p-2">
                  <input type="text" required value={r.titleFr} onChange={(e) => setResources((prev) => prev.map((x, i) => i === idx ? { ...x, titleFr: e.target.value } : x))} placeholder="Titre ressource" className="rounded border px-2 py-1" />
                  <input type="url" value={r.externalUrl} onChange={(e) => setResources((prev) => prev.map((x, i) => i === idx ? { ...x, externalUrl: e.target.value } : x))} placeholder="Lien https://..." className="rounded border px-2 py-1" />
                  <input type="text" value={r.descriptionFr} onChange={(e) => setResources((prev) => prev.map((x, i) => i === idx ? { ...x, descriptionFr: e.target.value } : x))} placeholder="Description" className="rounded border px-2 py-1" />
                  <button type="button" onClick={() => setResources((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-700 underline">Retirer</button>
                </div>
              ))}
            </div>

            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
              {dict.wizard.saveStep}
            </button>
          </form>
        )}

        {step === 5 && detail && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-600">{dict.workspace.rg65Notice} (RG33 vérifié côté serveur.)</p>
            <div className="rounded border bg-slate-50 p-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                <input type="email" aria-label="E-mail staff" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="E-mail exact du membre (organisateur, jury, mentor)" className="flex-1 rounded border bg-white px-2.5 py-1.5" />
                <button
                  type="button"
                  onClick={async () => {
                    setFeedback(null);
                    try {
                      setStaffCandidate(await sdk.auth.lookupMemberByEmail(staffEmail));
                    } catch (err) {
                      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                    }
                  }}
                  className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white"
                >
                  {dict.common.search}
                </button>
              </div>
              {staffCandidate && (
                <div className="space-y-2 border-t pt-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-bold text-emerald-900">{staffCandidate.firstName} {staffCandidate.lastName}</span>
                    <select value={staffRole} onChange={(e) => setStaffRole(e.target.value as HackathonMemberRole)} className="rounded border bg-white px-2 py-1">
                      <option value={HackathonMemberRole.JURY}>Jury</option>
                      <option value={HackathonMemberRole.MENTOR}>Mentor</option>
                      <option value={HackathonMemberRole.ORGANIZER}>Organisateur délégué</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {HACKATHON_PERMISSIONS.map((code) => {
                      const allowed = myHackPerms.includes(code);
                      return (
                        <label key={code} className={`flex items-center gap-1 ${allowed ? '' : 'opacity-45'}`}>
                          <input
                            type="checkbox"
                            disabled={!allowed}
                            checked={staffPerms.includes(code)}
                            onChange={(e) => setStaffPerms((prev) => e.target.checked ? [...prev, code] : prev.filter((x) => x !== code))}
                          />
                          <span>{dict.enums.permissionLabels[code] ?? code}</span>
                        </label>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await sdk.hackathons.assignStaff(detail.id, {
                          userId: staffCandidate.id,
                          role: staffRole,
                          permissionCodes: staffPerms,
                        });
                        setStaffCandidate(null);
                        setStaffEmail('');
                        await onReloadDetail(detail.id);
                        setFeedback({ kind: 'success', text: dict.common.savedSuccess });
                      } catch (err) {
                        setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                      }
                    }}
                    className="rounded bg-emerald-700 px-3 py-1.5 font-semibold text-white"
                  >
                    Affecter au hackathon
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              {detail.members.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2.5">
                  <div>
                    <span className="font-semibold">{m.user.firstName} {m.user.lastName}</span> — {m.contextualRole.label}
                    {m.permissions.length > 0 && <span className="text-slate-500"> (+{m.permissions.length} permissions)</span>}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await sdk.hackathons.removeStaff(detail.id, m.id);
                        await onReloadDetail(detail.id);
                      } catch (err) {
                        setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                      }
                    }}
                    className="text-rose-700 underline"
                  >
                    Retirer
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setStep(6)} className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
              {dict.common.next}
            </button>
          </div>
        )}

        {step === 6 && detail && (
          <div className="space-y-5 text-xs">
            <form onSubmit={saveStep6} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="wiz-quorum" className="block font-semibold mb-1">Quorum jury (RG77, défaut 2)</label>
                  <input id="wiz-quorum" type="number" min={1} max={20} value={juryQuorum} onChange={(e) => setJuryQuorum(Number(e.target.value))} className="w-full rounded border px-3 py-1.5" />
                </div>
                <div>
                  <label htmlFor="wiz-jmode" className="block font-semibold mb-1">Mode d’affectation jury (RG78)</label>
                  <select id="wiz-jmode" value={juryAssignmentMode} onChange={(e) => setJuryAssignmentMode(e.target.value as JuryAssignmentMode)} className="w-full rounded border px-3 py-1.5 bg-white">
                    <option value={JuryAssignmentMode.ALL}>Tous les jurés notent tout</option>
                    <option value={JuryAssignmentMode.MANUAL}>Affectation manuelle</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 border-t pt-3">
                <div className="flex items-center justify-between">
                  <p className="font-bold">Critères sur échelle 0–10 (Total : {weightSum} %)</p>
                  <button type="button" onClick={() => setCriteria((prev) => [...prev, { labelFr: '', labelEn: '', weightPercent: 0, tieBreakerOrder: prev.length + 1 }])} className="rounded border px-2.5 py-1 font-semibold">
                    + Critère
                  </button>
                </div>
                {criteria.map((c, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-5 items-center rounded border p-2">
                    <input type="text" required value={c.labelFr} onChange={(e) => setCriteria((prev) => prev.map((x, i) => i === idx ? { ...x, labelFr: e.target.value } : x))} placeholder="Critère (FR)" className="rounded border px-2 py-1" />
                    <input type="text" value={c.labelEn} onChange={(e) => setCriteria((prev) => prev.map((x, i) => i === idx ? { ...x, labelEn: e.target.value } : x))} placeholder="Criterion (EN)" className="rounded border px-2 py-1" />
                    <input type="number" min={1} max={100} required value={c.weightPercent} onChange={(e) => setCriteria((prev) => prev.map((x, i) => i === idx ? { ...x, weightPercent: Number(e.target.value) } : x))} placeholder="%" className="rounded border px-2 py-1" />
                    <input type="number" min={1} max={100} required value={c.tieBreakerOrder} onChange={(e) => setCriteria((prev) => prev.map((x, i) => i === idx ? { ...x, tieBreakerOrder: Number(e.target.value) } : x))} placeholder="Ordre départage" className="rounded border px-2 py-1" />
                    <button type="button" onClick={() => setCriteria((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-700 underline">Retirer</button>
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t pt-3">
                <div className="flex items-center justify-between">
                  <p className="font-bold">Prix & Récompenses (RG80)</p>
                  <button type="button" onClick={() => setPrizes((prev) => [...prev, { titleFr: '', rewardFr: '', rankMin: 2, rankMax: 2, isSpecial: false, maxWinners: 1 }])} className="rounded border px-2.5 py-1 font-semibold">
                    + Prix
                  </button>
                </div>
                {prizes.map((p, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-6 items-center rounded border p-2">
                    <input type="text" required value={p.titleFr} onChange={(e) => setPrizes((prev) => prev.map((x, i) => i === idx ? { ...x, titleFr: e.target.value } : x))} placeholder="Titre prix" className="rounded border px-2 py-1" />
                    <input type="text" value={p.rewardFr} onChange={(e) => setPrizes((prev) => prev.map((x, i) => i === idx ? { ...x, rewardFr: e.target.value } : x))} placeholder="Dotation" className="rounded border px-2 py-1" />
                    <label className="flex items-center gap-1">
                      <input type="checkbox" checked={p.isSpecial} onChange={(e) => setPrizes((prev) => prev.map((x, i) => i === idx ? { ...x, isSpecial: e.target.checked } : x))} />
                      <span>Spécial</span>
                    </label>
                    <input type="number" min={1} disabled={p.isSpecial} value={p.rankMin} onChange={(e) => setPrizes((prev) => prev.map((x, i) => i === idx ? { ...x, rankMin: Number(e.target.value) } : x))} placeholder="Rang min" className="rounded border px-2 py-1 disabled:opacity-40" />
                    <input type="number" min={1} disabled={p.isSpecial} value={p.rankMax} onChange={(e) => setPrizes((prev) => prev.map((x, i) => i === idx ? { ...x, rankMax: Number(e.target.value) } : x))} placeholder="Rang max" className="rounded border px-2 py-1 disabled:opacity-40" />
                    <button type="button" onClick={() => setPrizes((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-700 underline">Retirer</button>
                  </div>
                ))}
              </div>

              <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
                {dict.wizard.saveStep}
              </button>
            </form>

            {juryAssignmentMode === JuryAssignmentMode.MANUAL && (
              <div className="border-t pt-3 space-y-2">
                <p className="font-bold text-slate-800">Affectation manuelle du jury (RG78)</p>
                <div className="flex flex-wrap gap-2">
                  <select value={assignJuryMemberId} onChange={(e) => setAssignJuryMemberId(e.target.value)} className="rounded border bg-white px-2.5 py-1.5">
                    <option value="">-- Membre du jury --</option>
                    {juryMembers.map((j) => (
                      <option key={j.id} value={j.id}>{j.user.firstName} {j.user.lastName}</option>
                    ))}
                  </select>
                  <select value={assignParticipationId} onChange={(e) => setAssignParticipationId(e.target.value)} className="rounded border bg-white px-2.5 py-1.5">
                    <option value="">-- Participation / Équipe --</option>
                    {participations.map((p) => (
                      <option key={p.id} value={p.id}>{p.team?.name ?? p.teamId}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!assignJuryMemberId || !assignParticipationId}
                    onClick={async () => {
                      try {
                        await sdk.evaluation.assignJury(detail.id, assignJuryMemberId, assignParticipationId);
                        await onReloadDetail(detail.id);
                        setFeedback({ kind: 'success', text: 'Affectation jury enregistrée (RG78).' });
                      } catch (err) {
                        setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                      }
                    }}
                    className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white disabled:opacity-40"
                  >
                    Affecter
                  </button>
                </div>
                <p className="text-slate-500">{detail.juryAssignments.length} affectation(s) enregistrée(s).</p>
              </div>
            )}
          </div>
        )}

        {step === 7 && detail && (
          <div className="space-y-4">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 space-y-2 text-xs">
              <p className="font-bold text-emerald-950 text-sm">{dict.wizard.publicPreview}</p>
              <p className="text-base font-bold text-slate-900">{titleFr || titleEn}</p>
              <p className="text-slate-700">{themeFr || themeEn}</p>
              <p className="text-slate-600 whitespace-pre-line">{descFr || descEn}</p>
              <div className="flex flex-wrap gap-3 pt-2 text-slate-700">
                <span>• Profils : {allowedProfiles.map((p) => dict.enums.profileType[p]).join(', ')}</span>
                <span>• Places : {maxTeams || 'Illimitées'}</span>
                {detail.registrationClosesAt && (
                  <span>• Clôture : {formatOuagadougouDate(detail.registrationClosesAt, locale)}</span>
                )}
                <span>• Sponsors : {detail.sponsors?.length ?? 0}</span>
                <span>• Critères : {detail.criteria.length} ({weightSum} %)</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {detail.status === HackathonStatus.DRAFT && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await sdk.hackathons.publish(detail.id);
                        await onReloadDetail(detail.id);
                        setFeedback({ kind: 'success', text: 'Hackathon publié avec succès !' });
                      } catch (err) {
                        setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                      }
                    }}
                    className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white"
                  >
                    {dict.wizard.publishNow}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await sdk.hackathons.deleteDraft(detail.id);
                        await onHackathonCreated('');
                        setFeedback({ kind: 'success', text: 'Brouillon supprimé logiquement (RG13/RG87).' });
                      } catch (err) {
                        setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                      }
                    }}
                    className="rounded-md border border-rose-300 px-4 py-2 font-semibold text-rose-700"
                  >
                    {dict.wizard.deleteDraft}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={async () => {
                  try {
                    const dup = await sdk.hackathons.duplicate(detail.id);
                    await onHackathonCreated(dup.id);
                    setFeedback({ kind: 'success', text: `Dupliqué en brouillon (${dup.slug}).` });
                  } catch (err) {
                    setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                  }
                }}
                className="rounded-md border px-4 py-2 font-semibold"
              >
                Dupliquer (RG62)
              </button>

              {detail.status === HackathonStatus.RESULTS_PUBLISHED && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await sdk.hackathons.archive(detail.id);
                      await onReloadDetail(detail.id);
                      setFeedback({ kind: 'success', text: 'Hackathon archivé (RG87).' });
                    } catch (err) {
                      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                    }
                  }}
                  className="rounded-md bg-slate-900 px-4 py-2 font-semibold text-white"
                >
                  {dict.wizard.archiveHackathon}
                </button>
              )}
            </div>

            {detail.status !== HackathonStatus.DRAFT &&
              detail.status !== HackathonStatus.CANCELLED &&
              detail.status !== HackathonStatus.ARCHIVED && (
                <div className="border-t pt-3 flex flex-wrap gap-2 text-xs">
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Motif obligatoire d'annulation (RG71)"
                    className="flex-1 rounded border px-3 py-1.5"
                  />
                  <button
                    type="button"
                    disabled={!cancelReason.trim()}
                    onClick={async () => {
                      try {
                        await sdk.hackathons.cancel(detail.id, cancelReason.trim());
                        setCancelReason('');
                        await onReloadDetail(detail.id);
                        setFeedback({ kind: 'success', text: 'Hackathon annulé (RG71).' });
                      } catch (err) {
                        setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                      }
                    }}
                    className="rounded bg-rose-700 px-3 py-1.5 font-semibold text-white disabled:opacity-40"
                  >
                    {dict.wizard.cancelHackathon}
                  </button>
                </div>
              )}
          </div>
        )}
      </div>
    </Card>
  );
}
