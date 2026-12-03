'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatOuagadougouDate } from '@fasohack/i18n';
import {
  AdminMetricsSummary,
  AuditLogItem,
  ContentReportItem,
  ContentReportStatus,
  GlobalRole,
  LanguageCode,
  ProjectModerationMetadataItem,
} from '@fasohack/shared';
import { Lock } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner, StatusBadge } from '../../components/ui/primitives';

export default function AdminConsolePage() {
  const { locale, dict, user } = useApp();
  const [metrics, setMetrics] = useState<AdminMetricsSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditAction, setAuditAction] = useState('');
  const [auditTargetType, setAuditTargetType] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [reports, setReports] = useState<ContentReportItem[]>([]);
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

  useEffect(() => {
    if (!user || user.globalRole !== GlobalRole.SUPER_ADMIN) return;
    void Promise.all([
      sdk.admin.getMetrics().then(setMetrics).catch(() => null),
      loadLogs(),
      sdk.admin.listReports().then(setReports).catch(() => []),
      sdk.admin.getModerationProjectsMetadata().then(setProjectMeta).catch(() => []),
      sdk.admin.getPublicPlatformStatus().then((s) => setMaintenance(s.maintenanceMode)).catch(() => null),
    ]);
  }, [user, loadLogs]);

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
      await loadLogs();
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
      await loadLogs();
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const pageSize = 15;
  const totalAuditPages = Math.max(1, Math.ceil(auditLogs.length / pageSize));
  const pagedLogs = auditLogs.slice((auditPage - 1) * pageSize, auditPage * pageSize);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
        <Lock className="h-6 w-6 text-rose-700" aria-hidden="true" />
        {dict.workspace.adminConsoleTitle}
      </h1>

      <FeedbackBanner kind="warning" message={dict.workspace.rg53Notice} />
      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      {metrics && (
        <div className="grid gap-3 sm:grid-cols-5 text-sm">
          <Card title="Utilisateurs"><p className="text-2xl font-bold">{metrics.usersTotal}</p></Card>
          <Card title="Organisations"><p className="text-2xl font-bold">{metrics.organizationsTotal}</p></Card>
          <Card title="Hackathons"><p className="text-2xl font-bold">{metrics.hackathonsTotal}</p></Card>
          <Card title="Participations"><p className="text-2xl font-bold">{metrics.activeParticipations}</p></Card>
          <Card title="Signalements"><p className="text-2xl font-bold text-rose-700">{metrics.openReports}</p></Card>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Maintenance, Bornes (§11.2) & Suspensions (ADM-04 à ADM-06)">
          <div className="space-y-4 text-sm">
            <button
              type="button"
              onClick={async () => {
                const updated = await sdk.admin.setMaintenanceMode(!maintenance, 'Maintenance en cours', 'Maintenance in progress');
                setMaintenance(updated.maintenanceMode);
              }}
              className={`rounded-md px-4 py-2 text-xs font-bold text-white ${maintenance ? 'bg-emerald-700' : 'bg-rose-700'}`}
            >
              {maintenance ? 'Désactiver le mode maintenance' : 'Activer le mode maintenance'}
            </button>

            <form onSubmit={handleSuspend} className="space-y-2 border-t pt-3">
              <div className="flex gap-2">
                <select aria-label="Type de cible" value={targetKind} onChange={(e) => setTargetKind(e.target.value as 'user' | 'org' | 'hackathon')} className="rounded border px-2 py-1.5 bg-white">
                  <option value="hackathon">Hackathon</option>
                  <option value="org">Organisation</option>
                  <option value="user">Utilisateur</option>
                </select>
                <input type="text" required aria-label="UUID cible" value={targetId} onChange={(e) => setTargetId(e.target.value)} placeholder="UUID cible" className="flex-1 rounded border px-3 py-1.5 font-mono text-xs" />
              </div>
              <input type="text" required minLength={5} aria-label="Motif suspension" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif obligatoire (RG08/RG09/RG67)" className="w-full rounded border px-3 py-1.5" />
              <div className="flex gap-2">
                <button type="submit" className="rounded bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white">
                  Suspendre la cible
                </button>
                <button type="button" onClick={handleUnsuspend} className="rounded border px-3 py-1.5 text-xs font-semibold">
                  Lever la suspension
                </button>
              </div>
            </form>

            <div className="border-t pt-3 space-y-2 text-xs">
              <p className="font-bold text-slate-800">Bornes globales fichiers & langues (§11.2)</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <input type="number" min={1} max={20} aria-label="Fichiers max" value={maxFiles} onChange={(e) => setMaxFiles(Number(e.target.value))} className="rounded border px-2 py-1" />
                <input type="number" min={1} max={100} aria-label="Taille max Mo" value={maxSizeMb} onChange={(e) => setMaxSizeMb(Number(e.target.value))} className="rounded border px-2 py-1" />
                <input type="text" aria-label="Formats autorisés" value={formatsCsv} onChange={(e) => setFormatsCsv(e.target.value)} className="rounded border px-2 py-1" />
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
                className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white"
              >
                Enregistrer les bornes
              </button>
            </div>
          </div>
        </Card>

        <Card title="Signalements & Métadonnées projets uniquement (RG53)">
          <div className="space-y-3 text-xs">
            {reports.map((rep) => (
              <div key={rep.id} className="flex items-center justify-between rounded border p-2">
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
                      className="rounded bg-rose-700 px-2 py-1 text-white"
                    >
                      Masquer cible
                    </button>
                  )}
                </div>
              </div>
            ))}
            <div className="border-t pt-2">
              <p className="font-bold text-slate-700 mb-1">Vue v_project_moderation_metadata ({projectMeta.length}) :</p>
              {projectMeta.slice(0, 5).map((pm) => (
                <p key={pm.id} className="text-slate-600">• {pm.title} ({pm.visibility})</p>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card title="Journaux d’audit système (ADM-08)">
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <input type="text" aria-label="Filtrer par action" value={auditAction} onChange={(e) => setAuditAction(e.target.value)} placeholder="Action (ex: HACKATHON_CREATED)" className="rounded border px-2.5 py-1" />
            <input type="text" aria-label="Filtrer par type cible" value={auditTargetType} onChange={(e) => setAuditTargetType(e.target.value)} placeholder="Cible (ex: Hackathon, User)" className="rounded border px-2.5 py-1" />
            <button type="button" onClick={loadLogs} className="rounded bg-slate-900 px-3 py-1 font-semibold text-white">
              {dict.common.filter}
            </button>
          </div>

          <div className="space-y-1">
            {pagedLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between border-b py-1.5">
                <span><strong>{log.action}</strong> — {log.targetType} ({log.targetId ?? '—'})</span>
                <span className="text-slate-500">{formatOuagadougouDate(log.createdAt, locale)}</span>
              </div>
            ))}
          </div>

          {totalAuditPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button type="button" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40">
                {dict.common.previous}
              </button>
              <span>{dict.common.pageLabel} {auditPage} / {totalAuditPages}</span>
              <button type="button" disabled={auditPage >= totalAuditPages} onClick={() => setAuditPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40">
                {dict.common.next}
              </button>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
