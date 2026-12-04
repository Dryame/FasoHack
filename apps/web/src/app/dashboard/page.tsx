'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate } from '@fasohack/i18n';
import { InboxNotificationItem, ParticipationHistoryItem } from '@fasohack/shared';
import { Bell, FolderGit2, Trophy, Users } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { sdk } from '../../lib/sdk';
import { Card, StatusBadge } from '../../components/ui/primitives';

export default function DashboardPage() {
  const { locale, dict, user, authLoading } = useApp();
  const [history, setHistory] = useState<ParticipationHistoryItem[]>([]);
  const [inbox, setInbox] = useState<InboxNotificationItem[]>([]);

  useEffect(() => {
    if (!user) return;
    void sdk.notifications.getMyHistory().then(setHistory).catch(() => setHistory([]));
    void sdk.notifications.listInbox().then(setInbox).catch(() => setInbox([]));
  }, [user]);

  if (authLoading) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;
  if (!user) {
    return (
      <Card title={dict.nav.dashboard}>
        <p className="text-sm text-slate-600 mb-3">Veuillez vous connecter pour accéder à votre espace.</p>
        <Link href="/login" className="inline-block rounded-full bg-[#045D2F] px-5 py-2 text-sm font-semibold text-white">
          {dict.nav.login}
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-[#024B27] via-[#045D2F] to-[#08733B] p-6 sm:p-7 text-white shadow-[0_12px_32px_rgba(4,93,47,0.12)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-[#F5B700]">
            {dict.enums.profileType[user.profileType]}
          </span>
          <h1 className="mt-2 text-2xl font-extrabold">
            Bonjour {user.firstName} {user.lastName}
          </h1>
          <p className="text-xs text-emerald-100/90">{user.globalRole}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/teams" className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#045D2F] shadow-sm hover:bg-[#EAF7EF]">
            <Users className="h-4 w-4" />
            {dict.nav.teams}
          </Link>
          <Link href="/profile" className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B700] px-4 py-2 text-xs font-bold text-[#0B1B2B] shadow-sm hover:bg-[#E2A900]">
            <Bell className="h-4 w-4" />
            {dict.nav.profile}
          </Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Mes participations aux hackathons" className="lg:col-span-2">
          {history.length === 0 ? (
            <div className="text-sm text-slate-600 space-y-2">
              <p>{dict.common.noData}</p>
              <Link href="/hackathons" className="inline-block text-[#045D2F] font-bold hover:underline">
                {dict.publicZone.browseHackathons} →
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((item) => {
                const p = item.participation;
                return (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[#FAFCFB] p-4 text-sm">
                    <div>
                      <p className="font-bold text-[#0B1B2B]">
                        {p.team.name} — {item.hackathon.translations[0]?.title ?? item.hackathon.slug}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        <StatusBadge label={dict.enums.participationStatus[p.status] ?? p.status} tone="info" />
                        <StatusBadge label={dict.enums.submissionStatus[p.submissionStatus] ?? p.submissionStatus} tone="neutral" />
                      </div>
                    </div>
                    <Link
                      href={`/workspace/participations/${p.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#045D2F] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#034724]"
                    >
                      <FolderGit2 className="h-3.5 w-3.5" />
                      {dict.workspace.projectWorkspace}
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card title={dict.workspace.notificationsTitle}>
          {inbox.length === 0 ? (
            <p className="text-sm text-slate-500">{dict.common.noData}</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {inbox.slice(0, 8).map((n) => (
                <li key={n.id} className={`rounded-xl border p-3 ${n.readAt ? 'bg-white border-slate-200' : 'bg-[#EAF7EF] border-[#BDE4CC]'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B1B2B]">{n.subject ?? n.eventType}</span>
                    {!n.readAt && (
                      <button
                        type="button"
                        onClick={async () => {
                          await sdk.notifications.markAsRead(n.id);
                          setInbox((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
                        }}
                        className="font-semibold text-[#045D2F] underline"
                      >
                        Lu
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-slate-700">{n.body}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{formatOuagadougouDate(n.createdAt, locale)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Accès rapides">
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/hackathons" className="rounded-xl bg-[#EEF8F2] border border-[#CDE9D7] px-4 py-2 font-semibold text-[#045D2F] hover:bg-[#DFF2E7]">
            <Trophy className="inline h-4 w-4 mr-1.5 text-[#F5B700]" />
            {dict.publicZone.browseHackathons}
          </Link>
          <Link href="/jury" className="rounded-xl bg-[#EEF8F2] border border-[#CDE9D7] px-4 py-2 font-semibold text-[#045D2F] hover:bg-[#DFF2E7]">
            {dict.nav.jury}
          </Link>
          <Link href="/organizer" className="rounded-xl bg-[#EEF8F2] border border-[#CDE9D7] px-4 py-2 font-semibold text-[#045D2F] hover:bg-[#DFF2E7]">
            {dict.nav.organizer}
          </Link>
        </div>
      </Card>
    </div>
  );
}
