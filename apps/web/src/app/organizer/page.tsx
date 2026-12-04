'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AnnouncementTarget,
  HackathonManageDetail,
  HackathonPublicSummary,
  HackathonStatus,
  LanguageCode,
  OrganizationSummary,
  ParticipationItem,
  RankingPreviewEntry,
  sanitizePlainText,
} from '@fasohack/shared';
import { Briefcase } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { downloadTextFile, getErrorMessage, sdk } from '../../lib/sdk';
import { HackathonWizard } from '../../components/organizer/hackathon-wizard';
import { OrganizationPanel } from '../../components/organizer/organization-panel';
import { Card, FeedbackBanner, StatusBadge, WorkspaceBanner } from '../../components/ui/primitives';

export default function OrganizerStudioPage() {
  const { locale, dict, user } = useApp();
  const [orgs, setOrgs] = useState<OrganizationSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [myHackathons, setMyHackathons] = useState<HackathonPublicSummary[]>([]);
  const [selectedHackathonId, setSelectedHackathonId] = useState('');
  const [detail, setDetail] = useState<HackathonManageDetail | null>(null);
  const [participations, setParticipations] = useState<ParticipationItem[]>([]);
  const [rankingPreview, setRankingPreview] = useState<RankingPreviewEntry[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [specialPrizeId, setSpecialPrizeId] = useState('');
  const [specialParticipationId, setSpecialParticipationId] = useState('');
  const [publishStepUpCode, setPublishStepUpCode] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const [orgList, hackList] = await Promise.all([
        sdk.organizations.listMine().catch(() => []),
        sdk.hackathons.listMine().catch(() => []),
      ]);
      setOrgs(orgList);
      setMyHackathons(hackList);
      if (orgList[0]) setSelectedOrgId((prev) => prev || orgList[0].id);
    } catch {
      setOrgs([]);
      setMyHackathons([]);
    }
  }, []);

  const loadHackathonDetail = useCallback(async (hackathonId: string) => {
    setSelectedHackathonId(hackathonId);
    if (!hackathonId) {
      setDetail(null);
      setParticipations([]);
      setRankingPreview([]);
      return;
    }
    try {
      const [full, parts, rank] = await Promise.all([
        sdk.hackathons.getManageDetail(hackathonId),
        sdk.participations.list(hackathonId).catch(() => []),
        sdk.evaluation.getRankingPreview(hackathonId).catch(() => []),
      ]);
      setDetail(full);
      setParticipations(parts);
      setRankingPreview(rank);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  }, [dict.common.errorGeneric]);

  useEffect(() => {
    if (user) void loadWorkspace();
  }, [user, loadWorkspace]);

  if (!user) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;

  const specialPrizes = detail?.prizes?.filter((p) => p.isSpecial) ?? [];

  return (
    <div className="w-full space-y-6">
      <WorkspaceBanner
        eyebrow="Studio Organisateur"
        title={dict.nav.organizer}
        subtitle="Créez vos organisations, configurez vos hackathons, validez les équipes et publiez les résultats officiels."
        icon={<Briefcase className="h-7 w-7" />}
      />

      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      <OrganizationPanel
        orgs={orgs}
        selectedOrgId={selectedOrgId}
        onSelectOrg={setSelectedOrgId}
        onOrgsChanged={loadWorkspace}
      />

      <Card title={dict.wizard.myHackathonsTitle}>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => void loadHackathonDetail('')}
            className={`rounded-full border px-4 py-1.5 font-semibold transition ${
              !selectedHackathonId ? 'border-[#045D2F] bg-[#E7F5EC] text-[#045D2F]' : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            + Nouveau brouillon
          </button>
          {myHackathons.map((h) => {
            const title =
              h.translations?.find((t) => t.language.toLowerCase() === locale)?.title ??
              h.translations?.[0]?.title ??
              h.slug;
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => void loadHackathonDetail(h.id)}
                className={`flex items-center gap-2 rounded-full border px-4 py-1.5 transition ${
                  selectedHackathonId === h.id ? 'border-[#045D2F] bg-[#E7F5EC] font-bold text-[#045D2F]' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <span>{title}</span>
                <StatusBadge label={dict.enums.hackathonStatus[h.status] ?? h.status} tone={h.status === HackathonStatus.DRAFT ? 'warning' : 'info'} />
              </button>
            );
          })}
        </div>
      </Card>

      <HackathonWizard
        orgs={orgs}
        selectedOrgId={selectedOrgId}
        detail={detail}
        participations={participations}
        onHackathonCreated={async (id) => {
          await loadWorkspace();
          await loadHackathonDetail(id);
        }}
        onReloadDetail={loadHackathonDetail}
      />

      {detail && (
        <Card title="Pilotage, Participants, Support & Délibération">
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs">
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
                      await sdk.hackathons.transitionPhase(detail.id, st);
                      await loadHackathonDetail(detail.id);
                      setFeedback({ kind: 'success', text: `Phase basculée vers ${st}` });
                    } catch (err) {
                      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                    }
                  }}
                  className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-medium hover:bg-[#F4FAF6] hover:border-[#045D2F]/35"
                >
                  → {dict.enums.hackathonStatus[st]}
                </button>
              ))}
              <button
                type="button"
                onClick={async () => {
                  const csv = await sdk.participations.exportCsv(detail.id);
                  downloadTextFile(`participants-${detail.slug}.csv`, csv, 'text/csv;charset=utf-8');
                }}
                className="rounded-full border border-[#045D2F]/30 bg-[#F4FAF6] px-3.5 py-1.5 font-semibold text-[#045D2F]"
              >
                {dict.common.exportCsv} (Participants)
              </button>
              <button
                type="button"
                onClick={async () => {
                  const csv = await sdk.evaluation.exportResultsCsv(detail.id);
                  downloadTextFile(`resultats-${detail.slug}.csv`, csv, 'text/csv;charset=utf-8');
                }}
                className="rounded-full border border-[#045D2F]/30 bg-[#F4FAF6] px-3.5 py-1.5 font-semibold text-[#045D2F]"
              >
                {dict.common.exportCsv} (Résultats)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
              <input
                type="password"
                aria-label="Code 2FA ou mot de passe"
                value={publishStepUpCode}
                onChange={(e) => setPublishStepUpCode(e.target.value)}
                placeholder="Code 2FA ou mot de passe (§7.4)"
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await sdk.evaluation.closeEvaluation(detail.id);
                    const isTotp = /^\d{6}$/.test(publishStepUpCode.trim());
                    await sdk.evaluation.publishResults(
                      detail.id,
                      isTotp ? { totpCode: publishStepUpCode.trim() } : { currentPassword: publishStepUpCode },
                    );
                    await loadHackathonDetail(detail.id);
                    setFeedback({ kind: 'success', text: dict.workspace.publishLevelA });
                  } catch (err) {
                    setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                  }
                }}
                className="rounded-full bg-[#F5B700] px-4 py-1.5 font-bold text-[#0B1B2B] hover:bg-[#E2A900]"
              >
                {dict.workspace.publishLevelA}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const isTotp = /^\d{6}$/.test(publishStepUpCode.trim());
                    await sdk.evaluation.publishDetailedScores(
                      detail.id,
                      isTotp ? { totpCode: publishStepUpCode.trim() } : { currentPassword: publishStepUpCode },
                    );
                    await loadHackathonDetail(detail.id);
                    setFeedback({ kind: 'success', text: dict.workspace.publishLevelB });
                  } catch (err) {
                    setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                  }
                }}
                className="rounded-full bg-[#0B1B2B] px-4 py-1.5 font-semibold text-white hover:bg-[#172D44]"
              >
                {dict.workspace.publishLevelB}
              </button>
            </div>

            {specialPrizes.length > 0 && participations.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
                <span className="font-bold">Prix spécial (RG80) :</span>
                <select value={specialPrizeId} onChange={(e) => setSpecialPrizeId(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5">
                  <option value="">-- Prix --</option>
                  {specialPrizes.map((sp) => (
                    <option key={sp.id} value={sp.id}>{sp.translations[0]?.title ?? sp.id}</option>
                  ))}
                </select>
                <select value={specialParticipationId} onChange={(e) => setSpecialParticipationId(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5">
                  <option value="">-- Équipe --</option>
                  {participations.map((p) => (
                    <option key={p.id} value={p.id}>{p.team?.name ?? p.teamId}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!specialPrizeId || !specialParticipationId}
                  onClick={async () => {
                    try {
                      await sdk.evaluation.assignSpecialLaureate(detail.id, specialPrizeId, specialParticipationId);
                      setFeedback({ kind: 'success', text: 'Lauréat spécial attribué.' });
                    } catch (err) {
                      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                    }
                  }}
                  className="rounded-full bg-[#045D2F] px-4 py-1.5 font-semibold text-white disabled:opacity-40"
                >
                  Attribuer
                </button>
              </div>
            )}

            <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
              <p className="font-bold text-[#0B1B2B]">Publier une annonce ciblée (SUI-05)</p>
              <div className="flex flex-wrap gap-2">
                <input type="text" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Titre" className="rounded-xl border border-slate-200 px-3 py-1.5" />
                <input type="text" value={annContent} onChange={(e) => setAnnContent(e.target.value)} placeholder="Contenu" className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-1.5" />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await sdk.realtime.publishAnnouncement(detail.id, {
                        target: AnnouncementTarget.ALL,
                        isPinned: true,
                        translations: [{ language: LanguageCode.FR, title: sanitizePlainText(annTitle), content: sanitizePlainText(annContent) }],
                      });
                      setAnnTitle('');
                      setAnnContent('');
                      setFeedback({ kind: 'success', text: 'Annonce diffusée en temps réel.' });
                    } catch (err) {
                      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                    }
                  }}
                  className="rounded-full bg-[#045D2F] px-4 py-1.5 font-semibold text-white hover:bg-[#034724]"
                >
                  Diffuser
                </button>
              </div>
            </div>

            {participations.length > 0 && (
              <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
                <p className="font-bold text-[#0B1B2B]">Participations & Liste d’attente ({participations.length})</p>
                {participations.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#FAFCFB] p-3">
                    <span>
                      <strong>{p.team?.name ?? p.teamId}</strong> — {dict.enums.participationStatus[p.status]}
                      {p.waitlistPosition ? ` (#${p.waitlistPosition})` : ''}
                      {p.profileValidated ? ' • Profil validé' : ''}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await sdk.participations.decide(detail.id, p.id, { accept: true });
                          await loadHackathonDetail(detail.id);
                        }}
                        className="rounded-full bg-[#045D2F] px-3 py-1 font-semibold text-white"
                      >
                        Accepter
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await sdk.participations.decide(detail.id, p.id, { accept: false, reason: 'Capacité ou critères non remplis' });
                          await loadHackathonDetail(detail.id);
                        }}
                        className="rounded-full border border-rose-300 px-3 py-1 font-semibold text-rose-700"
                      >
                        Rejeter
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await sdk.participations.validateProfile(detail.id, p.id, { approved: true });
                          await loadHackathonDetail(detail.id);
                        }}
                        className="rounded-full border border-slate-300 bg-white px-3 py-1 font-semibold"
                      >
                        Valider profil (RG84)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {rankingPreview.length > 0 && (
              <div className="border-t border-slate-100 pt-3 text-xs">
                <p className="font-bold text-[#0B1B2B] mb-2">Prévisualisation du classement (RG76 / RG77)</p>
                {rankingPreview.map((r) => (
                  <div key={r.participationId} className="flex justify-between border-b border-slate-100 py-1.5">
                    <span>#{r.rank} — {r.teamName} ({r.projectTitle})</span>
                    <span className="font-mono font-semibold text-[#045D2F]">{r.weightedAverage.toFixed(2)} ({r.juryCompletedCount} jurys)</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

