'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate, resolveTranslation, toApiLanguage } from '@fasohack/i18n';
import {
  EligibilityCheckResult,
  HackathonPublicSummary,
  ProjectItem,
  PublicResultsPayload,
  TeamSummary,
} from '@fasohack/shared';
import { Calendar, Download, Trophy, Users } from 'lucide-react';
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
    return <p className="text-sm text-slate-500">{dict.common.loading}</p>;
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

  return (
    <div className="space-y-6">
      {resolvedObj.isFallback && <FeedbackBanner kind="warning" message={dict.common.fallbackBanner} />}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <StatusBadge label={dict.enums.hackathonStatus[hackathon.status] ?? hackathon.status} tone="info" />
            <StatusBadge label={dict.enums.locationMode[hackathon.locationMode]} tone="neutral" />
            {hackathon.organization && (
              <Link
                href={`/organizations/${hackathon.organization.slug}`}
                className="text-sm font-medium text-emerald-700 hover:underline"
              >
                {hackathon.organization.name}
              </Link>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadTextFile(`${hackathon.slug}.ics`, buildHackathonIcs(hackathon), 'text/calendar')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100"
            >
              <Calendar className="h-3.5 w-3.5" />
              {dict.common.exportIcal}
            </button>
            {user && (
              <Link
                href={`/hackathons/${hackathon.slug}/live`}
                className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                {dict.workspace.liveRoomTitle}
              </Link>
            )}
          </div>
        </div>

        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{tr?.title ?? hackathon.title ?? hackathon.slug}</h1>
        <p className="text-sm font-medium text-emerald-800">{tr?.theme ?? hackathon.theme}</p>
        <p className="whitespace-pre-line text-sm text-slate-700">{tr?.description ?? hackathon.description}</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 text-sm font-semibold">
        <button type="button" onClick={() => setTab('overview')} className={`rounded-md px-3 py-1.5 ${tab === 'overview' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
          Calendrier & Inscription
        </button>
        <button type="button" onClick={() => setTab('rules')} className={`rounded-md px-3 py-1.5 ${tab === 'rules' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
          {dict.publicZone.rulesTab} & {dict.publicZone.faqTab}
        </button>
        {hackathon.resultsPublished && (
          <>
            <button type="button" onClick={() => setTab('results')} className={`rounded-md px-3 py-1.5 ${tab === 'results' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {dict.publicZone.resultsTab}
            </button>
            <button type="button" onClick={() => setTab('projects')} className={`rounded-md px-3 py-1.5 ${tab === 'projects' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {dict.publicZone.projectsTab}
            </button>
          </>
        )}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Jalons chronologiques (Ouagadougou)" className="lg:col-span-2">
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div><dt className="text-slate-500">Ouverture inscriptions</dt><dd className="font-semibold">{formatOuagadougouDate(hackathon.registrationOpensAt, locale)}</dd></div>
              <div><dt className="text-slate-500">Clôture inscriptions</dt><dd className="font-semibold">{formatOuagadougouDate(hackathon.registrationClosesAt, locale)}</dd></div>
              <div><dt className="text-slate-500">Début du hackathon</dt><dd className="font-semibold">{formatOuagadougouDate(hackathon.startsAt, locale)}</dd></div>
              <div><dt className="text-slate-500">Limite de soumission</dt><dd className="font-semibold">{formatOuagadougouDate(hackathon.submissionDeadline, locale)}</dd></div>
              <div><dt className="text-slate-500">Fin événement</dt><dd className="font-semibold">{formatOuagadougouDate(hackathon.endsAt, locale)}</dd></div>
              <div><dt className="text-slate-500">Fin évaluation</dt><dd className="font-semibold">{formatOuagadougouDate(hackathon.evaluationEndsAt, locale)}</dd></div>
            </dl>
            <div className="mt-4 pt-4 border-t border-slate-100 text-sm text-slate-700 space-y-1">
              <p><strong>Profils autorisés :</strong> {hackathon.allowedProfiles.map((p) => dict.enums.profileType[p]).join(', ') || '—'}</p>
              <p><strong>{dict.publicZone.teamConstraints} :</strong> {hackathon.teamSizeMin ?? 1} à {hackathon.teamSizeMax ?? '∞'} membres</p>
            </div>
          </Card>

          <Card title="Participer">
            {!user ? (
              <div className="space-y-3 text-sm">
                <p className="text-slate-600">Connectez-vous pour inscrire votre équipe ou participer en solo.</p>
                <Link href={`/login?redirect=${encodeURIComponent(`/hackathons/${hackathon.slug}`)}`} className="block text-center rounded-md bg-emerald-700 py-2 font-semibold text-white">
                  {dict.nav.login}
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">{dict.workspace.teamRegister}</label>
                  <select
                    value={selectedTeamId}
                    onChange={(e) => setSelectedTeamId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">-- Sélectionner une équipe --</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button type="button" onClick={handleCheckEligibility} disabled={!selectedTeamId} className="flex-1 rounded-md border border-slate-300 py-1.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50">
                      {dict.workspace.checkEligibility}
                    </button>
                    <button type="button" onClick={handleRegisterTeam} disabled={!selectedTeamId} className="flex-1 rounded-md bg-emerald-700 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
                      {dict.workspace.teamRegister}
                    </button>
                  </div>
                  {eligibility && (
                    <div className={`rounded-md p-2.5 text-xs ${eligibility.eligible ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>
                      <p className="font-semibold">{eligibility.eligible ? 'Équipe éligible' : 'Conditions non remplies :'}</p>
                      {eligibility.reasons.map((r) => (
                        <p key={r}>• {r}</p>
                      ))}
                    </div>
                  )}
                </div>

                {(hackathon.teamSizeMin === null || hackathon.teamSizeMin <= 1) && (
                  <div className="border-t border-slate-100 pt-3 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">{dict.workspace.soloRegister} (EQP-04)</label>
                    <input
                      type="text"
                      value={soloTeamName}
                      onChange={(e) => setSoloTeamName(e.target.value)}
                      placeholder="Nom d'équipe solo (optionnel)"
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                    />
                    <button type="button" onClick={handleRegisterSolo} className="w-full rounded-md border border-emerald-700 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">
                      <Users className="inline h-3.5 w-3.5 mr-1" />
                      {dict.workspace.soloRegister}
                    </button>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'rules' && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title={dict.publicZone.rulesTab}>
            <p className="whitespace-pre-line text-sm text-slate-700">{tr?.rules || dict.common.noData}</p>
          </Card>
          <Card title={dict.publicZone.faqTab}>
            <p className="whitespace-pre-line text-sm text-slate-700">{tr?.faq || dict.common.noData}</p>
          </Card>
        </div>
      )}

      {tab === 'results' && results && (
        <Card title={dict.publicZone.resultsPublishedTitle}>
          <div className="space-y-4">
            {results.specialLaureates.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-amber-800">Prix spéciaux</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {results.specialLaureates.map((sl) => (
                    <div key={`${sl.prizeId}-${sl.participationId}`} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                      <p className="font-bold text-amber-900"><Trophy className="inline h-4 w-4 mr-1" />{sl.prizeTitle}</p>
                      <p className="text-amber-800">{sl.teamName}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Rang</th>
                    <th className="py-2 pr-4">Équipe</th>
                    <th className="py-2 pr-4">Projet</th>
                    <th className="py-2">Score pondéré</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {results.ranking.map((row) => (
                    <tr key={row.participationId}>
                      <td className="py-2.5 pr-4 font-bold">#{row.rank}</td>
                      <td className="py-2.5 pr-4 font-semibold">{row.teamName}</td>
                      <td className="py-2.5 pr-4">{row.projectTitle}</td>
                      <td className="py-2.5 font-mono">{row.weightedAverage.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
      )}

      {hackathon.announcements && hackathon.announcements.length > 0 && (
        <Card title="Annonces officielles">
          <div className="space-y-3">
            {hackathon.announcements.map((ann) => {
              const annTr = resolveTranslation(ann.translations, locale, hackathon.primaryLanguage).item;
              return (
                <div key={ann.id} className="rounded-lg border border-slate-200 p-3 text-sm space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-slate-900">{annTr?.title ?? 'Annonce'}</p>
                    {ann.isPinned && <StatusBadge label="Épinglée" tone="info" />}
                  </div>
                  <p className="whitespace-pre-line text-slate-700">{annTr?.content ?? ''}</p>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {user && (
        <Card title="Signaler un contenu public inapproprié (PRJ-11)">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Décrivez le motif du signalement (min. 5 caractères)..."
              className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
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
              className="rounded-md border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              Signaler
            </button>
          </div>
        </Card>
      )}

      {tab === 'projects' && (
        <div className="grid gap-4 md:grid-cols-2">
          {publicProjects.length === 0 ? (
            <Card><p className="text-sm text-slate-600">{dict.common.noData}</p></Card>
          ) : (
            publicProjects.map((proj) => (
              <Card key={proj.id} title={proj.title}>
                <p className="text-sm text-slate-700">{proj.description}</p>
                {proj.submissions?.[0]?.files && proj.submissions[0].files.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {proj.submissions[0].files.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={async () => {
                          const { downloadUrl } = await sdk.projects.getFileDownloadUrl(f.id);
                          window.location.assign(downloadUrl);
                        }}
                        className="inline-flex items-center gap-1.5 mr-3 text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {f.fileName}
                      </button>
                    ))}
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
