'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatOuagadougouDate } from '@fasohack/i18n';
import {
  AdminFeedbackItem,
  AdminMetricsSummary,
  AdminUserListItem,
  AuditLogItem,
  ContentReportItem,
  ContentReportStatus,
  GlobalRole,
  LanguageCode,
  ProjectModerationMetadataItem,
} from '@fasohack/shared';
import { Activity, KeyRound, Lock, ShieldAlert, Users } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner, StatusBadge, WorkspaceBanner } from '../../components/ui/primitives';

export default function AdminConsolePage() {
  const { locale, dict, user } = useApp();
  const [metrics, setMetrics] = useState<AdminMetricsSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditAction, setAuditAction] = useState('');
  const [auditTargetType, setAuditTargetType] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [reports, setReports] = useState<ContentReportItem[]>([]);
  const [feedbacks, setFeedbacks] = useState<AdminFeedbackItem[]>([]);
  const [usersList, setUsersList] = useState<AdminUserListItem[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [projectMeta, setProjectMeta] = useState<ProjectModerationMetadataItem[]>([]);
  const [maintenance, setMaintenance] = useState(false);
  const [targetKind, setTargetKind] = useState<'user' | 'org' | 'hackathon'>('hackathon');
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState('');
  const [maxFiles, setMaxFiles] = useState(10);
  const [maxSizeMb, setMaxSizeMb] = useState(50);
  const [formatsCsv, setFormatsCsv] = useState('pdf, zip, png, jpg, mp4, pptx, md, txt');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadLogs = useCallback(async () => {
    try {
      const logs = await sdk.admin.queryAuditLogs({
        action: auditAction.trim() || undefined,
        targetType: auditTargetType.trim() || undefined,
      });
      setAuditLogs(logs);
      setAuditPage(1);
    } catch {
      setAuditLogs([]);
    }
  }, [auditAction, auditTargetType]);

  const loadUsers = useCallback(async () => {
    try {
      const list = await sdk.admin.listUsers(userSearch.trim() || undefined);
      setUsersList(list);
    } catch {
      setUsersList([]);
    }
  }, [userSearch]);

  useEffect(() => {
    if (!user || user.globalRole !== GlobalRole.SUPER_ADMIN) return;
    void Promise.all([
      sdk.admin.getMetrics().then(setMetrics).catch(() => null),
      loadLogs(),
      loadUsers(),
      sdk.admin.listReports().then(setReports).catch(() => []),
      sdk.admin.listFeedbacks().then(setFeedbacks).catch(() => []),
      sdk.admin.getModerationProjectsMetadata().then(setProjectMeta).catch(() => []),
      sdk.admin.getPublicPlatformStatus().then((s) => setMaintenance(s.maintenanceMode)).catch(() => null),
    ]);
  }, [user, loadLogs, loadUsers]);

  if (!user || user.globalRole !== GlobalRole.SUPER_ADMIN) {
    return <FeedbackBanner kind="error" message="Accès réservé au Super-Admin (RG02)." />;
  }

  const handleSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      if (targetKind === 'user') await sdk.admin.suspendUser(targetId, reason);
      if (targetKind === 'org') await sdk.admin.suspendOrganization(targetId, reason);
      if (targetKind === 'hackathon') await sdk.admin.suspendHackathon(targetId, reason);
      setFeedback({ kind: 'success', text: 'Suspension enregistrée et journalisée.' });
      await Promise.all([loadLogs(), loadUsers()]);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleUnsuspend = async () => {
    if (!targetId.trim()) return;
    setFeedback(null);
    try {
      if (targetKind === 'user') await sdk.admin.unsuspendUser(targetId);
      if (targetKind === 'org') await sdk.admin.unsuspendOrganization(targetId);
      if (targetKind === 'hackathon') await sdk.admin.unsuspendHackathon(targetId);
      setFeedback({ kind: 'success', text: 'Suspension levée et journalisée.' });
      await Promise.all([loadLogs(), loadUsers()]);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const pageSize = 15;
  const totalAuditPages = Math.max(1, Math.ceil(auditLogs.length / pageSize));
  const pagedLogs = auditLogs.slice((auditPage - 1) * pageSize, auditPage * pageSize);

  return (
    <div className="w-full space-y-6">
      <WorkspaceBanner
        eyebrow="Administration Plateforme (RG02 / §9.5)"
        title={dict.workspace.adminConsoleTitle}
        subtitle="Supervision temps réel, télémétrie, gouvernance des accès, modération et journaux d'audit."
        icon={<Lock className="h-7 w-7" />}
      />

      <FeedbackBanner kind="warning" message={dict.workspace.rg53Notice} />
      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      {metrics?.alerts && metrics.alerts.length > 0 && (
        <div className="space-y-2">
          {metrics.alerts.map((alert) => (
            <FeedbackBanner key={alert.code} kind={alert.severity === 'CRITICAL' ? 'error' : 'warning'} message={`[${alert.code}] ${alert.message}`} />
          ))}
        </div>
      )}

      {metrics && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 text-sm">
            <Card title="Utilisateurs"><p className="text-3xl font-black text-[#045D2F]">{metrics.usersTotal}</p></Card>
            <Card title="Organisations"><p className="text-3xl font-black text-[#0B1B2B]">{metrics.organizationsTotal}</p></Card>
            <Card title="Hackathons"><p className="text-3xl font-black text-[#0B1B2B]">{metrics.hackathonsTotal}</p></Card>
            <Card title="Participations"><p className="text-3xl font-black text-[#045D2F]">{metrics.activeParticipations}</p></Card>
            <Card title="Signalements"><p className="text-3xl font-black text-rose-700">{metrics.openReports}</p></Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3 text-xs">
            <Card title="Télémétrie API & BullMQ (ADM-01)">
              <div className="space-y-1.5 text-slate-700">
                <p><Activity className="inline h-3.5 w-3.5 mr-1 text-[#045D2F]" />P50 / P95 latence : <strong>{metrics.apiTelemetry?.p50Ms ?? 0} ms / {metrics.apiTelemetry?.p95Ms ?? 0} ms</strong></p>
                <p>Taux 4xx / 5xx : <strong>{metrics.apiTelemetry?.errorRate4xxPct ?? 0}% / {metrics.apiTelemetry?.errorRate5xxPct ?? 0}%</strong></p>
                <p>Base / Redis / ClamAV : <strong>{metrics.health?.database} / {metrics.health?.redisQueue} / {metrics.health?.clamavEnabled ? 'ON' : 'OFF'}</strong></p>
                <p>BullMQ (attente / actifs / échecs) : <strong>{metrics.bullmq?.waiting ?? 0} / {metrics.bullmq?.active ?? 0} / {metrics.bullmq?.failed ?? 0}</strong></p>
              </div>
            </Card>

            <Card title="Notifications & Canaux (NOT-10)">
              <div className="space-y-1.5 text-slate-700">
                <p>Envois 24h (réussis / échecs) : <strong>{metrics.notificationsSent24h ?? 0} / {metrics.notificationsFailed24h ?? 0}</strong></p>
                <p>Taux d’échec 24h : <strong>{metrics.notificationFailureRatePct ?? 0}%</strong></p>
                <p>Volume SMS cumulé : <strong>{metrics.smsVolumeTotal ?? 0}</strong></p>
                {metrics.notificationsByEvent && metrics.notificationsByEvent.slice(0, 4).map((ev) => (
                  <p key={`${ev.eventType}-${ev.status}`} className="text-slate-600">• {ev.eventType} ({ev.status}) : {ev._count.id}</p>
                ))}
              </div>
            </Card>

            <Card title="Entonnoir d’adoption & UX (ADM-03)">
              <div className="space-y-1.5 text-slate-700">
                <p>Comptes vérifiés : <strong>{metrics.uxFunnel?.verifiedUsers ?? 0} ({metrics.uxFunnel?.verificationRatePct ?? 0}%)</strong></p>
                <p>Équipes / Soumissions finalisées : <strong>{metrics.uxFunnel?.teamsTotal ?? 0} / {metrics.uxFunnel?.submittedProjects ?? 0}</strong></p>
                <p>Taux brouillons non soumis : <strong>{metrics.uxFunnel?.submissionAbandonmentPct ?? 0}%</strong></p>
                <p>Mobile vs Desktop : <strong>{metrics.uxFunnel?.clientTelemetry.mobileSharePct ?? 0}% / {metrics.uxFunnel?.clientTelemetry.desktopSharePct ?? 0}%</strong> (moy. {metrics.uxFunnel?.clientTelemetry.avgPageLoadMs ?? 0} ms)</p>
              </div>
            </Card>
          </div>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Maintenance, Opérations (§9.5) & Suspensions (ADM-02 / ADM-05)">
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const updated = await sdk.admin.setMaintenanceMode(!maintenance, 'Maintenance en cours', 'Maintenance in progress');
                  setMaintenance(updated.maintenanceMode);
                }}
                className={`rounded-full px-4 py-1.5 text-xs font-bold text-white ${maintenance ? 'bg-[#045D2F]' : 'bg-rose-700'}`}
              >
                {maintenance ? 'Désactiver le mode maintenance' : 'Activer le mode maintenance'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const rot = await sdk.admin.rotateEncryptionKeys();
                    setFeedback({
                      kind: 'success',
                      text: `Rotation v${rot.targetVersion} terminée (${rot.rotatedChannels} canaux, ${rot.rotatedTwoFactorSecrets} secrets 2FA).`,
                    });
                    await sdk.admin.getMetrics().then(setMetrics).catch(() => null);
                  } catch (err) {
                    setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-4 py-1.5 text-xs font-semibold hover:bg-slate-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Rotation clés AES-256 (v{metrics?.health?.encryptionKeyVersion ?? 1})
              </button>
            </div>

            {metrics?.operations && (
              <div className="rounded-xl bg-[#F4FAF6] border border-[#CDE9D7] p-3 text-xs text-slate-700 space-y-1">
                <p>Dernier cron : <strong>{metrics.operations.lastSchedulerEvent ? `${metrics.operations.lastSchedulerEvent.action} (${formatOuagadougouDate(metrics.operations.lastSchedulerEvent.createdAt, locale)})` : 'Aucun événement'}</strong></p>
                <p>Dernière sauvegarde vérifiée : <strong>{metrics.operations.lastBackup ? `${metrics.operations.lastBackup.artifactName} (${formatOuagadougouDate(metrics.operations.lastBackup.recordedAt, locale)})` : 'Non enregistrée'}</strong></p>
              </div>
            )}

            <form onSubmit={handleSuspend} className="space-y-2.5 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap gap-2">
                <select aria-label="Type de cible" value={targetKind} onChange={(e) => setTargetKind(e.target.value as 'user' | 'org' | 'hackathon')} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm">
                  <option value="hackathon">Hackathon</option>
                  <option value="org">Organisation</option>
                  <option value="user">Utilisateur</option>
                </select>
                <input type="text" required aria-label="UUID cible" value={targetId} onChange={(e) => setTargetId(e.target.value)} placeholder="UUID cible" className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-1.5 font-mono text-xs" />
              </div>
              <input type="text" required minLength={5} aria-label="Motif suspension" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif obligatoire (RG08/RG09/RG67)" className="w-full rounded-xl border border-slate-200 px-3 py-1.5" />
              <div className="flex gap-2">
                <button type="submit" className="rounded-full bg-rose-700 px-4 py-1.5 text-xs font-semibold text-white">
                  Suspendre la cible
                </button>
                <button type="button" onClick={handleUnsuspend} className="rounded-full border border-slate-300 px-4 py-1.5 text-xs font-semibold hover:bg-slate-50">
                  Lever la suspension
                </button>
              </div>
            </form>

            <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
              <p className="font-bold text-[#0B1B2B]">Bornes globales fichiers & langues (§11.2 / ADM-09)</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <input type="number" min={1} max={20} aria-label="Fichiers max" value={maxFiles} onChange={(e) => setMaxFiles(Number(e.target.value))} className="rounded-xl border border-slate-200 px-3 py-1.5" />
                <input type="number" min={1} max={100} aria-label="Taille max Mo" value={maxSizeMb} onChange={(e) => setMaxSizeMb(Number(e.target.value))} className="rounded-xl border border-slate-200 px-3 py-1.5" />
                <input type="text" aria-label="Formats autorisés" value={formatsCsv} onChange={(e) => setFormatsCsv(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-1.5" />
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await sdk.admin.updatePlatformBounds({
                      maxFilesPerSubmission: maxFiles,
                      maxFileSizeMb: maxSizeMb,
                      allowedFileFormats: formatsCsv.split(',').map((s) => s.trim()).filter(Boolean),
                      activeLanguages: [LanguageCode.FR, LanguageCode.EN],
                    });
                    setFeedback({ kind: 'success', text: 'Bornes globales mises à jour.' });
                  } catch (err) {
                    setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                  }
                }}
                className="rounded-full bg-[#0B1B2B] px-4 py-1.5 font-semibold text-white"
              >
                Enregistrer les bornes
              </button>
            </div>
          </div>
        </Card>

        <Card title="Signalements (RG53) & Retours utilisateurs (ADM-04)">
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <p className="font-bold text-[#0B1B2B] flex items-center gap-1"><ShieldAlert className="h-3.5 w-3.5 text-rose-700" /> Signalements publics ({reports.length})</p>
              {reports.map((rep) => (
                <div key={rep.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#FAFCFB] p-2.5">
                  <div>
                    <span className="font-bold">{rep.targetType}</span> — {rep.reason}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={rep.status} tone={rep.status === 'OPEN' ? 'danger' : 'neutral'} />
                    {rep.status === ContentReportStatus.OPEN && (
                      <button
                        type="button"
                        onClick={async () => {
                          const updated = await sdk.admin.handleReport(rep.id, ContentReportStatus.ACTIONED, true);
                          setReports((prev) => prev.map((x) => (x.id === rep.id ? updated : x)));
                        }}
                        className="rounded-full bg-rose-700 px-3 py-1 font-semibold text-white"
                      >
                        Masquer cible
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-2">
              <p className="font-bold text-[#0B1B2B]">Retours utilisateurs ({feedbacks.length})</p>
              {feedbacks.length === 0 ? (
                <p className="text-slate-500">Aucun retour enregistré.</p>
              ) : (
                feedbacks.slice(0, 8).map((fb) => (
                  <div key={fb.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#FAFCFB] p-2.5">
                    <div>
                      <span className="font-bold">[{fb.category}]</span> {fb.message}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge label={fb.status} tone={fb.status === 'RESOLVED' ? 'success' : 'warning'} />
                      {fb.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const updated = await sdk.admin.handleFeedback(fb.id, 'RESOLVED');
                            setFeedbacks((prev) => prev.map((x) => (x.id === fb.id ? updated : x)));
                          }}
                          className="rounded-full bg-[#045D2F] px-3 py-1 font-semibold text-white"
                        >
                          Résoudre
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-slate-100 pt-2">
              <p className="font-bold text-slate-700 mb-1">Vue v_project_moderation_metadata ({projectMeta.length}) :</p>
              {projectMeta.slice(0, 5).map((pm) => (
                <p key={pm.id} className="text-slate-600">• {pm.title} ({pm.visibility})</p>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card title="Gestion des comptes & Réinitialisation forcée (ADM-06)">
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Rechercher par prénom ou nom..."
              className="flex-1 min-w-[220px] rounded-xl border border-slate-200 px-3.5 py-2"
            />
            <button type="button" onClick={loadUsers} className="rounded-full bg-[#0B1B2B] px-4 py-2 font-semibold text-white">
              <Users className="inline h-3.5 w-3.5 mr-1" />
              Rechercher
            </button>
          </div>
          <div className="space-y-1.5">
            {usersList.slice(0, 12).map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2">
                <div>
                  <span className="font-bold">
                    {u.profile ? `${u.profile.firstName} ${u.profile.lastName}` : u.id}
                  </span>{' '}
                  <span className="text-slate-500">({u.globalRole} • 2FA: {u.twoFactorEnabled ? 'ON' : 'OFF'})</span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge label={u.status} tone={u.status === 'ACTIVE' ? 'success' : 'danger'} />
                  {u.globalRole !== GlobalRole.SUPER_ADMIN && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await sdk.admin.forcePasswordReset(u.id);
                          setFeedback({ kind: 'success', text: res.message });
                        } catch (err) {
                          setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                        }
                      }}
                      className="rounded-full border border-slate-300 px-3 py-1 font-semibold hover:bg-slate-100"
                    >
                      Forcer reset MDP
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card title="Journaux d’audit système (ADM-07)">
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <input type="text" aria-label="Filtrer par action" value={auditAction} onChange={(e) => setAuditAction(e.target.value)} placeholder="Action (ex: HACKATHON_CREATED)" className="rounded-xl border border-slate-200 px-3 py-1.5" />
            <input type="text" aria-label="Filtrer par type cible" value={auditTargetType} onChange={(e) => setAuditTargetType(e.target.value)} placeholder="Cible (ex: Hackathon, User)" className="rounded-xl border border-slate-200 px-3 py-1.5" />
            <button type="button" onClick={loadLogs} className="rounded-full bg-[#0B1B2B] px-4 py-1.5 font-semibold text-white">
              {dict.common.filter}
            </button>
          </div>

          <div className="space-y-1">
            {pagedLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between border-b border-slate-100 py-1.5">
                <span><strong>{log.action}</strong> — {log.targetType} ({log.targetId ?? '—'})</span>
                <span className="text-slate-500">{formatOuagadougouDate(log.createdAt, locale)}</span>
              </div>
            ))}
          </div>

          {totalAuditPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button type="button" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => p - 1)} className="rounded-full border px-3 py-1 disabled:opacity-40">
                {dict.common.previous}
              </button>
              <span>{dict.common.pageLabel} {auditPage} / {totalAuditPages}</span>
              <button type="button" disabled={auditPage >= totalAuditPages} onClick={() => setAuditPage((p) => p + 1)} className="rounded-full border px-3 py-1 disabled:opacity-40">
                {dict.common.next}
              </button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

