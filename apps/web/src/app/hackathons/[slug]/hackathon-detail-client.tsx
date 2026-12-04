'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate, resolveTranslation, toApiLanguage } from '@fasohack/i18n';
import {
  EligibilityCheckResult,
  HackathonPublicSummary,
  HackathonStatus,
  ProjectItem,
  PublicResultsPayload,
  TeamSummary,
  sanitizeSafeUrl,
} from '@fasohack/shared';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  Flag,
  FolderGit2,
  HelpCircle,
  MapPin,
  Scale,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../../../lib/context/app-context';
import { buildHackathonIcs, downloadTextFile, getErrorMessage, sdk } from '../../../lib/sdk';
import { Card, FeedbackBanner, StatusBadge } from '../../../components/ui/primitives';

export function HackathonDetailClient({ slug }: { slug: string }) {
  const { locale, dict, user } = useApp();
  const [hackathon, setHackathon] = useState<HackathonPublicSummary | null>(null);
  const [results, setResults] = useState<PublicResultsPayload | null>(null);
  const [publicProjects, setPublicProjects] = useState<ProjectItem[]>([]);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [soloTeamName, setSoloTeamName] = useState('');
  const [eligibility, setEligibility] = useState<EligibilityCheckResult | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [tab, setTab] = useState<'overview' | 'rules' | 'projects' | 'results'>('overview');
  const [reportReason, setReportReason] = useState('');

  const loadData = useCallback(async () => {
    if (!slug) return;
    try {
      const h = await sdk.hackathons.getPublicBySlug(slug);
      setHackathon(h);
      if (h.resultsPublished) {
        const [res, projs] = await Promise.all([
          sdk.evaluation.getPublicResults(h.id).catch(() => null),
          sdk.projects.listPublicProjects(h.id).catch(() => []),
        ]);
        setResults(res);
        setPublicProjects(projs);
      }
    } catch {
      setHackathon(null);
    }
  }, [slug]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!user) return;
    void sdk.teams
      .listMine()
      .then((list) => {
        setTeams(list);
        if (list[0]) setSelectedTeamId(list[0].id);
      })
      .catch(() => setTeams([]));
  }, [user]);

  if (!hackathon) {
    return <p className="p-8 text-sm text-slate-500">{dict.common.loading}</p>;
  }

  const resolvedObj = hackathon.translations
    ? resolveTranslation(hackathon.translations, locale, hackathon.primaryLanguage)
    : {
        item: hackathon.resolvedTranslation ?? null,
        isFallback:
          hackathon.resolvedTranslation !== undefined &&
          hackathon.resolvedTranslation !== null &&
          hackathon.resolvedTranslation.language !== toApiLanguage(locale),
      };
  const tr = resolvedObj.item;
  const title = tr?.title ?? hackathon.title ?? hackathon.slug;
  const theme = tr?.theme ?? hackathon.theme;
  const description = tr?.description ?? hackathon.description;
  const safeBanner = sanitizeSafeUrl(hackathon.bannerUrl);

  const statusTone =
    hackathon.status === HackathonStatus.REGISTRATION_OPEN
      ? 'success'
      : hackathon.status === HackathonStatus.RESULTS_PUBLISHED || hackathon.status === HackathonStatus.ARCHIVED
        ? 'neutral'
        : 'info';

  const handleCheckEligibility = async () => {
    if (!selectedTeamId) return;
    setFeedback(null);
    try {
      const res = await sdk.participations.checkEligibility(hackathon.id, selectedTeamId);
      setEligibility(res);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleRegisterTeam = async () => {
    if (!selectedTeamId) return;
    setFeedback(null);
    try {
      const participation = await sdk.participations.registerTeam(hackathon.id, selectedTeamId);
      setFeedback({
        kind: 'success',
        text: `${dict.common.savedSuccess} (${dict.enums.participationStatus[participation.status]})`,
      });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleRegisterSolo = async () => {
    setFeedback(null);
    try {
      const participation = await sdk.participations.registerSolo(
        hackathon.id,
        soloTeamName.trim() || undefined,
      );
      setFeedback({
        kind: 'success',
        text: `${dict.common.savedSuccess} (${dict.enums.participationStatus[participation.status]})`,
      });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const timelineItems = [
    { step: '01', label: 'Ouverture inscriptions', value: formatOuagadougouDate(hackathon.registrationOpensAt, locale) },
    { step: '02', label: 'Clôture inscriptions', value: formatOuagadougouDate(hackathon.registrationClosesAt, locale) },
    { step: '03', label: 'Début du hackathon', value: formatOuagadougouDate(hackathon.startsAt, locale) },
    { step: '04', label: 'Limite de soumission', value: formatOuagadougouDate(hackathon.submissionDeadline, locale) },
    { step: '05', label: 'Fin événement', value: formatOuagadougouDate(hackathon.endsAt, locale) },
    { step: '06', label: 'Fin évaluation', value: formatOuagadougouDate(hackathon.evaluationEndsAt, locale) },
  ];

  return (
    <div className="w-full space-y-6">
      {resolvedObj.isFallback && <FeedbackBanner kind="warning" message={dict.common.fallbackBanner} />}

      {/* Bannière Héroïque du Hackathon */}
      <section className="rounded-3xl bg-gradient-to-br from-[#023B1E] via-[#045D2F] to-[#08703A] text-white border-b-4 border-[#F5B700] p-6 sm:p-8 lg:p-10 shadow-[0_18px_45px_rgba(4,93,47,0.18)]">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-white/15">
          <Link
            href="/hackathons"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/20 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{dict.nav.hackathons}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadTextFile(`${hackathon.slug}.ics`, buildHackathonIcs(hackathon), 'text/calendar')}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-bold text-white hover:bg-white/20 transition"
            >
              <Calendar className="h-3.5 w-3.5 text-[#F5B700]" />
              <span>{dict.common.exportIcal}</span>
            </button>
            {user && (
              <Link
                href={`/hackathons/${hackathon.slug}/live`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B700] px-4 py-1.5 text-xs font-extrabold text-[#0B1B2B] hover:bg-[#E2A900] transition shadow-sm"
              >
                <Activity className="h-3.5 w-3.5" />
                <span>{dict.workspace.liveRoomTitle}</span>
              </Link>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge label={dict.enums.hackathonStatus[hackathon.status] ?? hackathon.status} tone={statusTone} />
              <span className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-0.5 text-[11px] font-bold text-emerald-50">
                {dict.enums.locationMode[hackathon.locationMode]}
              </span>
              {hackathon.organization && (
                <Link
                  href={`/organizations/${hackathon.organization.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold text-[#F5B700] hover:bg-white/25 transition"
                >
                  <Building2 className="h-3 w-3" />
                  <span>{hackathon.organization.name}</span>
                </Link>
              )}
            </div>

            <div className="space-y-2">
              {theme && (
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#F5B700]">
                  {theme}
                </p>
              )}
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-black leading-[1.08] tracking-tight text-white">
                {title}
              </h1>
            </div>

            <div className="h-1 w-16 rounded-full bg-[#F5B700]" />

            <div className="flex flex-wrap gap-3 pt-1 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 font-semibold text-emerald-50">
                <MapPin className="h-3.5 w-3.5 text-[#F5B700]" />
                <span>{hackathon.location ?? dict.enums.locationMode[hackathon.locationMode]}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 font-semibold text-emerald-50">
                <Users className="h-3.5 w-3.5 text-[#F5B700]" />
                <span>{hackathon.teamSizeMin ?? 1}–{hackathon.teamSizeMax ?? '∞'} membres</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 font-mono font-semibold text-emerald-50">
                <Calendar className="h-3.5 w-3.5 text-[#F5B700]" />
                <span>{formatOuagadougouDate(hackathon.startsAt, locale)}</span>
              </span>
            </div>
          </div>

          <div className="lg:col-span-5">
            {safeBanner ? (
              <div className="overflow-hidden rounded-2xl border-2 border-white/25 bg-white p-1.5 shadow-xl">
                <img
                  src={safeBanner}
                  alt={title}
                  className="w-full h-auto aspect-[16/10] rounded-xl object-cover block"
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-white/15 bg-[#023118]/80 p-5 sm:p-6 space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#F5B700]">
                  Fiche synthèse • {dict.brand.timezoneLabel}
                </p>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-emerald-200/80">Clôture inscriptions</p>
                    <p className="mt-1 font-mono font-bold text-white">
                      {formatOuagadougouDate(hackathon.registrationClosesAt, locale)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-emerald-200/80">Limite soumission</p>
                    <p className="mt-1 font-mono font-bold text-white">
                      {formatOuagadougouDate(hackathon.submissionDeadline, locale)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-emerald-200/80">Langue principale</p>
                    <p className="mt-1 font-display font-extrabold text-[#F5B700]">
                      {hackathon.primaryLanguage}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-emerald-200/80">Taille d’équipe</p>
                    <p className="mt-1 font-mono font-bold text-white">
                      {hackathon.teamSizeMin ?? 1} à {hackathon.teamSizeMax ?? '∞'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Barre d'onglets structurée */}
      <nav
        aria-label="Sections du hackathon"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-950/10 bg-white p-2 shadow-sm text-xs sm:text-sm font-bold"
      >
        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 transition ${
            tab === 'overview'
              ? 'bg-[#045D2F] text-white shadow-sm'
              : 'text-slate-600 hover:bg-[#F4FAF6] hover:text-[#045D2F]'
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>Calendrier & Inscription</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('rules')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 transition ${
            tab === 'rules'
              ? 'bg-[#045D2F] text-white shadow-sm'
              : 'text-slate-600 hover:bg-[#F4FAF6] hover:text-[#045D2F]'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          <span>{dict.publicZone.rulesTab} & {dict.publicZone.faqTab}</span>
        </button>

        {hackathon.resultsPublished && (
          <>
            <button
              type="button"
              onClick={() => setTab('results')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 transition ${
                tab === 'results'
                  ? 'bg-[#045D2F] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-[#F4FAF6] hover:text-[#045D2F]'
              }`}
            >
              <Trophy className="h-4 w-4" />
              <span>{dict.publicZone.resultsTab}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('projects')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 transition ${
                tab === 'projects'
                  ? 'bg-[#045D2F] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-[#F4FAF6] hover:text-[#045D2F]'
              }`}
            >
              <FolderGit2 className="h-4 w-4" />
              <span>{dict.publicZone.projectsTab}</span>
            </button>
          </>
        )}
      </nav>

      {/* Onglet Vue générale & Inscription */}
      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-8 space-y-6">
            {description && (
              <Card title="Présentation du défi" subtitle={theme || undefined}>
                <p className="whitespace-pre-line text-sm text-slate-700 leading-relaxed">
                  {description}
                </p>
              </Card>
            )}

            <Card
              title="Jalons chronologiques officiels"
              subtitle={`Tous les horaires sont alignés sur ${dict.brand.timezoneLabel}`}
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {timelineItems.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-[#CBE4D4] bg-[#F4FAF6] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-bold text-[#045D2F]">{item.step}</span>
                      <Calendar className="h-3.5 w-3.5 text-[#045D2F]/70" />
                    </div>
                    <p className="text-xs font-bold text-slate-600">{item.label}</p>
                    <p className="font-mono text-xs font-bold text-[#0B1B2B]">{item.value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-5 pt-5 border-t border-slate-100 grid gap-4 sm:grid-cols-2 text-xs">
                <div className="rounded-xl bg-[#FAFCFB] border border-slate-200 p-3.5 space-y-2">
                  <p className="font-bold text-[#0B1B2B] flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-[#045D2F]" />
                    <span>Profils autorisés</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {hackathon.allowedProfiles.length > 0 ? (
                      hackathon.allowedProfiles.map((p) => (
                        <StatusBadge key={p} label={dict.enums.profileType[p] ?? p} tone="success" />
                      ))
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-[#FAFCFB] border border-slate-200 p-3.5 space-y-1.5">
                  <p className="font-bold text-[#0B1B2B] flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-[#045D2F]" />
                    <span>{dict.publicZone.teamConstraints}</span>
                  </p>
                  <p className="font-mono text-sm font-bold text-[#045D2F]">
                    {hackathon.teamSizeMin ?? 1} à {hackathon.teamSizeMax ?? '∞'} membres
                  </p>
                </div>
              </div>
            </Card>

            {hackathon.announcements && hackathon.announcements.length > 0 && (
              <Card title="Annonces officielles">
                <div className="space-y-3">
                  {hackathon.announcements.map((ann) => {
                    const annTr = resolveTranslation(ann.translations, locale, hackathon.primaryLanguage).item;
                    return (
                      <div
                        key={ann.id}
                        className="rounded-2xl border border-[#CBE4D4] bg-[#FAFCFB] p-4 text-sm space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-display font-extrabold text-[#0B1B2B]">{annTr?.title ?? 'Annonce'}</p>
                          {ann.isPinned && <StatusBadge label="Épinglée" tone="warning" />}
                        </div>
                        <p className="whitespace-pre-line text-slate-700 leading-relaxed">{annTr?.content ?? ''}</p>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>

          {/* Colonne latérale Inscription */}
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            <section className="rounded-2xl border border-emerald-950/15 bg-white overflow-hidden shadow-[0_12px_32px_rgba(4,93,47,0.08)]">
              <div className="bg-gradient-to-r from-[#023B1E] to-[#045D2F] px-5 py-4 text-white">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#F5B700]">Inscription</p>
                <h2 className="font-display text-lg font-extrabold">Participer à ce hackathon</h2>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                {!user ? (
                  <div className="space-y-3 text-sm">
                    <p className="text-slate-600 leading-relaxed">
                      Connectez-vous pour vérifier l’éligibilité de votre équipe, vous inscrire en groupe ou participer en solo.
                    </p>
                    <Link
                      href={`/login?redirect=${encodeURIComponent(`/hackathons/${hackathon.slug}`)}`}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#045D2F] py-2.5 text-sm font-bold text-white hover:bg-[#034724] transition"
                    >
                      <span>{dict.nav.login}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href={`/register?redirect=${encodeURIComponent(`/hackathons/${hackathon.slug}`)}`}
                      className="block w-full text-center rounded-full border border-[#045D2F]/30 bg-[#F4FAF6] py-2 text-xs font-bold text-[#045D2F] hover:bg-[#E7F5EC]"
                    >
                      {dict.nav.register}
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

                    <div className="space-y-2.5">
                      <label className="block text-xs font-bold text-[#0B1B2B]">
                        {dict.workspace.teamRegister}
                      </label>
                      <select
                        value={selectedTeamId}
                        onChange={(e) => setSelectedTeamId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                      >
                        <option value="">-- Sélectionner une équipe --</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </select>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleCheckEligibility}
                          disabled={!selectedTeamId}
                          className="rounded-xl border border-slate-300 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {dict.workspace.checkEligibility}
                        </button>
                        <button
                          type="button"
                          onClick={handleRegisterTeam}
                          disabled={!selectedTeamId}
                          className="rounded-xl bg-[#045D2F] py-2 text-xs font-bold text-white hover:bg-[#034724] disabled:opacity-50"
                        >
                          {dict.workspace.teamRegister}
                        </button>
                      </div>

                      {eligibility && (
                        <div
                          className={`rounded-xl border p-3 text-xs space-y-1 ${
                            eligibility.eligible
                              ? 'border-[#B6E2C7] bg-[#EAF7EF] text-[#045D2F]'
                              : 'border-rose-200 bg-rose-50 text-rose-900'
                          }`}
                        >
                          <p className="font-bold flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>{eligibility.eligible ? 'Équipe éligible' : 'Conditions non remplies :'}</span>
                          </p>
                          {eligibility.reasons.map((r) => (
                            <p key={r}>• {r}</p>
                          ))}
                        </div>
                      )}
                    </div>

                    {(hackathon.teamSizeMin === null || hackathon.teamSizeMin <= 1) && (
                      <div className="border-t border-slate-100 pt-4 space-y-2.5">
                        <label className="block text-xs font-bold text-[#0B1B2B]">
                          {dict.workspace.soloRegister} (EQP-04)
                        </label>
                        <input
                          type="text"
                          value={soloTeamName}
                          onChange={(e) => setSoloTeamName(e.target.value)}
                          placeholder="Nom d'équipe solo (optionnel)"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                        <button
                          type="button"
                          onClick={handleRegisterSolo}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-[#045D2F] bg-[#F4FAF6] py-2.5 text-xs font-extrabold text-[#045D2F] hover:bg-[#E7F5EC] transition"
                        >
                          <Users className="h-3.5 w-3.5" />
                          <span>{dict.workspace.soloRegister}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </aside>
        </div>
      )}

      {/* Onglet Règlement & FAQ */}
      {tab === 'rules' && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title={dict.publicZone.rulesTab}>
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF7EF] text-[#045D2F]">
                <Scale className="h-4 w-4" />
              </span>
              <p className="whitespace-pre-line text-sm text-slate-700 leading-relaxed">
                {tr?.rules || dict.common.noData}
              </p>
            </div>
          </Card>

          <Card title={dict.publicZone.faqTab}>
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3D9] text-[#926000]">
                <HelpCircle className="h-4 w-4" />
              </span>
              <p className="whitespace-pre-line text-sm text-slate-700 leading-relaxed">
                {tr?.faq || dict.common.noData}
              </p>
            </div>
          </Card>
        </div>
      )}

      {/* Onglet Résultats */}
      {tab === 'results' && results && (
        <Card title={dict.publicZone.resultsPublishedTitle}>
          <div className="space-y-6">
            {results.specialLaureates.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-[#F5B700]" />
                  <span>Prix spéciaux</span>
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {results.specialLaureates.map((sl) => (
                    <div
                      key={`${sl.prizeId}-${sl.participationId}`}
                      className="rounded-2xl border border-[#F7DA8A] bg-gradient-to-br from-[#FEF8E7] to-white p-4 text-sm space-y-1"
                    >
                      <p className="font-display font-extrabold text-[#0B1B2B] flex items-center gap-1.5">
                        <Trophy className="h-4 w-4 text-[#F5B700]" />
                        <span>{sl.prizeTitle}</span>
                      </p>
                      <p className="text-xs font-semibold text-amber-900">{sl.teamName}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F4FAF6] border-b border-slate-200 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-bold">Rang</th>
                    <th className="py-3 px-4 font-bold">Équipe</th>
                    <th className="py-3 px-4 font-bold">Projet</th>
                    <th className="py-3 px-4 font-bold text-right">Score pondéré</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {results.ranking.map((row) => (
                    <tr key={row.participationId} className="hover:bg-[#FAFCFB]">
                      <td className="py-3 px-4 font-mono font-bold text-[#045D2F]">#{row.rank}</td>
                      <td className="py-3 px-4 font-display font-bold text-[#0B1B2B]">{row.teamName}</td>
                      <td className="py-3 px-4 text-slate-700">{row.projectTitle}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#0B1B2B]">
                        {row.weightedAverage.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
      )}

      {/* Onglet Projets publics */}
      {tab === 'projects' && (
        <div className="grid gap-4 md:grid-cols-2">
          {publicProjects.length === 0 ? (
            <Card className="md:col-span-2">
              <p className="text-sm text-slate-600 text-center py-6">{dict.common.noData}</p>
            </Card>
          ) : (
            publicProjects.map((proj) => (
              <Card key={proj.id} title={proj.title}>
                <p className="text-sm text-slate-700 leading-relaxed">{proj.description}</p>
                {proj.submissions?.[0]?.files && proj.submissions[0].files.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                    {proj.submissions[0].files.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={async () => {
                          const { downloadUrl } = await sdk.projects.getFileDownloadUrl(f.id);
                          window.location.assign(downloadUrl);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#CBE4D4] bg-[#F4FAF6] px-3 py-1.5 text-xs font-bold text-[#045D2F] hover:bg-[#EAF7EF]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{f.fileName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* Signalement public (PRJ-11) discret et aligné */}
      {user && (
        <section className="rounded-2xl border border-rose-200/80 bg-white p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-800 shrink-0">
              <Flag className="h-4 w-4" />
              <span>Signalement public (PRJ-11)</span>
            </div>
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Signaler un contenu inapproprié (min. 5 caractères)..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={async () => {
                if (reportReason.trim().length < 5) return;
                try {
                  await sdk.admin.createReport('HACKATHON', hackathon.id, reportReason.trim());
                  setReportReason('');
                  setFeedback({ kind: 'success', text: 'Signalement transmis à la modération.' });
                } catch (err) {
                  setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                }
              }}
              className="rounded-full border border-rose-300 bg-rose-50 px-4 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 shrink-0"
            >
              Signaler
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
