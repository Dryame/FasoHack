'use client';

import React, { useEffect, useState } from 'react';
import { formatOuagadougouDate } from '@fasohack/i18n';
import {
  AdminMetricsSummary,
  AuditLogItem,
  ContentReportItem,
  ContentReportStatus,
  GlobalRole,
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
  const [reports, setReports] = useState<ContentReportItem[]>([]);
  const [projectMeta, setProjectMeta] = useState<ProjectModerationMetadataItem[]>([]);
  const [maintenance, setMaintenance] = useState(false);
  const [targetKind, setTargetKind] = useState<'user' | 'org' | 'hackathon'>('hackathon');
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!user || user.globalRole !== GlobalRole.SUPER_ADMIN) return;
    void Promise.all([
      sdk.admin.getMetrics().then(setMetrics).catch(() => null),
      sdk.admin.queryAuditLogs().then(setAuditLogs).catch(() => []),
      sdk.admin.listReports().then(setReports).catch(() => []),
      sdk.admin.getModerationProjectsMetadata().then(setProjectMeta).catch(() => []),
      sdk.admin.getPublicPlatformStatus().then((s) => setMaintenance(s.maintenanceMode)).catch(() => null),
    ]);
  }, [user]);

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
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
        <Lock className="h-6 w-6 text-rose-700" />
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
        <Card title="Maintenance & Suspensions (ADM-04 à ADM-06)">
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
                <select value={targetKind} onChange={(e) => setTargetKind(e.target.value as 'user' | 'org' | 'hackathon')} className="rounded border px-2 py-1.5 bg-white">
                  <option value="hackathon">Hackathon</option>
                  <option value="org">Organisation</option>
                  <option value="user">Utilisateur</option>
                </select>
                <input type="text" required value={targetId} onChange={(e) => setTargetId(e.target.value)} placeholder="UUID cible" className="flex-1 rounded border px-3 py-1.5 font-mono text-xs" />
              </div>
              <input type="text" required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif obligatoire (RG08/RG09/RG67)" className="w-full rounded border px-3 py-1.5" />
              <button type="submit" className="rounded bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white">
                Suspendre la cible
              </button>
            </form>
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
        <div className="max-h-72 overflow-y-auto text-xs space-y-1">
          {auditLogs.slice(0, 30).map((log) => (
            <div key={log.id} className="flex items-center justify-between border-b py-1.5">
              <span><strong>{log.action}</strong> — {log.targetType} ({log.targetId ?? '—'})</span>
              <span className="text-slate-500">{formatOuagadougouDate(log.createdAt, locale)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
