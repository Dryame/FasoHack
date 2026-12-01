'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AnnouncementTarget,
  HackathonPublicSummary,
  HackathonStatus,
  JuryAssignmentMode,
  LanguageCode,
  LocationMode,
  OrganizationSummary,
  OrganizationType,
  ParticipationItem,
  ProfileType,
  RankingPreviewEntry,
} from '@fasohack/shared';
import { useApp } from '../../lib/context/app-context';
import { downloadTextFile, getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner, StatusBadge } from '../../components/ui/primitives';

export default function OrganizerStudioPage() {
  const { dict, user } = useApp();
  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationType>(OrganizationType.UNIVERSITY);

  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [hackTitle, setHackTitle] = useState('');
  const [hackTheme, setHackTheme] = useState('');
  const [hackDesc, setHackDesc] = useState('');
  const [locationMode, setLocationMode] = useState<LocationMode>(LocationMode.HYBRID);
  const [activeHackathon, setActiveHackathon] = useState<HackathonPublicSummary | null>(null);
  const [hackathonIdInput, setHackathonIdInput] = useState('');
  const [participations, setParticipations] = useState<ParticipationItem[]>([]);
  const [rankingPreview, setRankingPreview] = useState<RankingPreviewEntry[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadOrgs = useCallback(async () => {
    try {
      const list = await sdk.organizations.listMine();
      setOrgs(list);
      if (list[0]) setSelectedOrgId((prev) => prev || list[0].id);
    } catch {
      setOrgs([]);
    }
  }, []);

  useEffect(() => {
    if (user) void loadOrgs();
  }, [user, loadOrgs]);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const created = await sdk.organizations.create({ name: orgName, type: orgType });
      setOrgName('');
      await loadOrgs();
      setSelectedOrgId(created.id);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleCreateHackathon = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const created = await sdk.hackathons.create({
        organizationId: selectedOrgId,
        primaryLanguage: LanguageCode.FR,
        locationMode,
        location: 'Ouagadougou',
        translations: [
          { language: LanguageCode.FR, title: hackTitle, theme: hackTheme, description: hackDesc },
        ],
      });
      setActiveHackathon(created);
      setHackathonIdInput(created.id);
      setFeedback({ kind: 'success', text: `Brouillon créé (${created.slug})` });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const targetHackathonId = activeHackathon?.id || hackathonIdInput;

  const loadParticipantsAndRanking = async () => {
    if (!targetHackathonId) return;
    try {
      const [parts, rank] = await Promise.all([
        sdk.participations.list(targetHackathonId),
        sdk.evaluation.getRankingPreview(targetHackathonId).catch(() => []),
      ]);
      setParticipations(parts);
      setRankingPreview(rank);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  if (!user) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{dict.nav.organizer}</h1>
      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="1. Mes organisations">
          <form onSubmit={handleCreateOrg} className="mb-4 flex flex-wrap gap-2 text-sm">
            <input type="text" required value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Nom de l'organisation" className="flex-1 rounded-md border px-3 py-1.5" />
            <select value={orgType} onChange={(e) => setOrgType(e.target.value as OrganizationType)} className="rounded-md border px-2 py-1.5 bg-white">
              {Object.values(OrganizationType).map((t) => (
                <option key={t} value={t}>{dict.enums.organizationType[t]}</option>
              ))}
            </select>
            <button type="submit" className="rounded-md bg-emerald-700 px-3 py-1.5 font-semibold text-white">{dict.common.create}</button>
          </form>
          <ul className="space-y-1.5 text-xs">
            {orgs.map((o) => (
              <li key={o.id} className="flex items-center justify-between rounded border p-2">
                <span className="font-semibold">{o.name} ({o.slug})</span>
                <StatusBadge label={o.status} tone={o.status === 'ACTIVE' ? 'success' : 'danger'} />
              </li>
            ))}
          </ul>
        </Card>

        <Card title="2. Créer un Hackathon (Assistant 7 étapes)">
          <form onSubmit={handleCreateHackathon} className="space-y-2.5 text-sm">
            <select required value={selectedOrgId} onChange={(e) => setSelectedOrgId(e.target.value)} className="w-full rounded-md border px-3 py-1.5 bg-white">
              <option value="">-- Organisation --</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
            <input type="text" required value={hackTitle} onChange={(e) => setHackTitle(e.target.value)} placeholder="Titre du hackathon" className="w-full rounded-md border px-3 py-1.5" />
            <input type="text" required value={hackTheme} onChange={(e) => setHackTheme(e.target.value)} placeholder="Thème" className="w-full rounded-md border px-3 py-1.5" />
            <textarea required rows={2} value={hackDesc} onChange={(e) => setHackDesc(e.target.value)} placeholder="Description" className="w-full rounded-md border px-3 py-1.5" />
            <select value={locationMode} onChange={(e) => setLocationMode(e.target.value as LocationMode)} className="w-full rounded-md border px-3 py-1.5 bg-white">
              {Object.values(LocationMode).map((m) => (
                <option key={m} value={m}>{dict.enums.locationMode[m]}</option>
              ))}
            </select>
            <button type="submit" disabled={!selectedOrgId} className="w-full rounded-md bg-emerald-700 py-2 font-semibold text-white disabled:opacity-50">
              Créer le brouillon (Étape 1)
            </button>
          </form>
        </Card>
      </div>

      <Card title="3. Pilotage, Cycles, Participants & Délibération">
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-2">
            <input type="text" value={hackathonIdInput} onChange={(e) => setHackathonIdInput(e.target.value)} placeholder="UUID Hackathon à piloter" className="flex-1 rounded-md border px-3 py-1.5 font-mono text-xs" />
            <button type="button" onClick={loadParticipantsAndRanking} className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
              Charger données
            </button>
            {targetHackathonId && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await sdk.hackathons.updateStep2(targetHackathonId, {
                        allowedProfiles: [ProfileType.STUDENT, ProfileType.SELF_TAUGHT, ProfileType.STARTUP],
                        teamSizeMin: 1,
                        teamSizeMax: 5,
                      });
                      const now = Date.now();
                      const iso = (days: number) => new Date(now + days * 86400000).toISOString();
                      await sdk.hackathons.updateStep3(targetHackathonId, {
                        registrationOpensAt: iso(1),
                        registrationClosesAt: iso(5),
                        startsAt: iso(6),
                        submissionDeadline: iso(8),
                        endsAt: iso(9),
                        evaluationStartsAt: iso(10),
                        evaluationEndsAt: iso(12),
                      });
                      await sdk.hackathons.updateStep4(targetHackathonId, {
                        translations: [{ language: LanguageCode.FR, rules: 'Règlement officiel FasoHack.', faq: 'FAQ disponible.' }],
                      });
                      await sdk.hackathons.updateEvaluationConfig(targetHackathonId, {
                        juryQuorum: 2,
                        juryAssignmentMode: JuryAssignmentMode.ALL,
                        criteria: [
                          { weightPercent: 50, tieBreakerOrder: 1, translations: [{ language: LanguageCode.FR, label: 'Innovation' }] },
                          { weightPercent: 50, tieBreakerOrder: 2, translations: [{ language: LanguageCode.FR, label: 'Exécution' }] },
                        ],
                      });
                      await sdk.hackathons.publish(targetHackathonId);
                      setFeedback({ kind: 'success', text: 'Étapes 2–6 complétées et hackathon publié !' });
                    } catch (err) {
                      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                    }
                  }}
                  className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Finaliser & Publier (RG86)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const dup = await sdk.hackathons.duplicate(targetHackathonId);
                    setHackathonIdInput(dup.id);
                    setFeedback({ kind: 'success', text: `Dupliqué : ${dup.slug}` });
                  }}
                  className="rounded-md border px-3 py-1.5 text-xs font-semibold"
                >
                  Dupliquer (RG62)
                </button>
              </>
            )}
          </div>

          {targetHackathonId && (
            <div className="flex flex-wrap gap-2 border-t pt-3 text-xs">
              {[
                HackathonStatus.REGISTRATION_OPEN,
                HackathonStatus.IN_PROGRESS,
                HackathonStatus.EVALUATION,
              ].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={async () => {
                    try {
                      await sdk.hackathons.transitionPhase(targetHackathonId, st);
                      setFeedback({ kind: 'success', text: `Phase basculée vers ${st}` });
                    } catch (err) {
                      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                    }
                  }}
                  className="rounded border px-2.5 py-1 hover:bg-slate-50"
                >
                  → {dict.enums.hackathonStatus[st]}
                </button>
              ))}
              <button
                type="button"
                onClick={async () => {
                  const csv = await sdk.participations.exportCsv(targetHackathonId);
                  downloadTextFile(`participants-${targetHackathonId}.csv`, csv, 'text/csv;charset=utf-8');
                }}
                className="rounded border px-2.5 py-1 font-semibold"
              >
                {dict.common.exportCsv} (Participants)
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await sdk.evaluation.closeEvaluation(targetHackathonId);
                    await sdk.evaluation.publishResults(targetHackathonId);
                    setFeedback({ kind: 'success', text: dict.workspace.publishLevelA });
                  } catch (err) {
                    setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                  }
                }}
                className="rounded bg-amber-500 px-2.5 py-1 font-bold text-slate-950"
              >
                {dict.workspace.publishLevelA}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await sdk.evaluation.publishDetailedScores(targetHackathonId);
                    setFeedback({ kind: 'success', text: dict.workspace.publishLevelB });
                  } catch (err) {
                    setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                  }
                }}
                className="rounded bg-slate-900 px-2.5 py-1 font-semibold text-white"
              >
                {dict.workspace.publishLevelB}
              </button>
            </div>
          )}

          {targetHackathonId && (
            <div className="border-t pt-3 space-y-2">
              <p className="text-xs font-bold text-slate-700">Publier une annonce ciblée (SUI-05)</p>
              <div className="flex flex-wrap gap-2">
                <input type="text" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Titre" className="rounded border px-2.5 py-1 text-xs" />
                <input type="text" value={annContent} onChange={(e) => setAnnContent(e.target.value)} placeholder="Contenu" className="flex-1 rounded border px-2.5 py-1 text-xs" />
                <button
                  type="button"
                  onClick={async () => {
                    await sdk.realtime.publishAnnouncement(targetHackathonId, {
                      target: AnnouncementTarget.ALL,
                      isPinned: true,
                      translations: [{ language: LanguageCode.FR, title: annTitle, content: annContent }],
                    });
                    setAnnTitle('');
                    setAnnContent('');
                    setFeedback({ kind: 'success', text: 'Annonce diffusée en temps réel.' });
                  }}
                  className="rounded bg-emerald-700 px-3 py-1 text-xs font-semibold text-white"
                >
                  Diffuser
                </button>
              </div>
            </div>
          )}

          {participations.length > 0 && (
            <div className="border-t pt-3 space-y-2">
              <p className="text-xs font-bold text-slate-700">Participations ({participations.length})</p>
              {participations.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2.5 text-xs">
                  <span>{p.team?.name ?? p.teamId} — {dict.enums.participationStatus[p.status]}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await sdk.participations.decide(targetHackathonId, p.id, { accept: true });
                        await loadParticipantsAndRanking();
                      }}
                      className="rounded bg-emerald-700 px-2 py-1 text-white"
                    >
                      Accepter
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await sdk.participations.validateProfile(targetHackathonId, p.id, { approved: true });
                        await loadParticipantsAndRanking();
                      }}
                      className="rounded border px-2 py-1"
                    >
                      Valider profil
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {rankingPreview.length > 0 && (
            <div className="border-t pt-3 text-xs">
              <p className="font-bold text-slate-700 mb-2">Prévisualisation du classement (RG76/RG77)</p>
              {rankingPreview.map((r) => (
                <div key={r.participationId} className="flex justify-between border-b py-1">
                  <span>#{r.rank} — {r.teamName} ({r.projectTitle})</span>
                  <span className="font-mono">{r.weightedAverage.toFixed(2)} ({r.juryCompletedCount} jurys)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
