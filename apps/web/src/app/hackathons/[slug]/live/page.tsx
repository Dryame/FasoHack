'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { resolveTranslation } from '@fasohack/i18n';
import {
  AnnouncementItem,
  HackathonPublicSummary,
  OrganizerLiveSummary,
  ParticipantLiveStatus,
  SupportRequestItem,
} from '@fasohack/shared';
import { Activity, Send } from 'lucide-react';
import { useApp } from '../../../../lib/context/app-context';
import { getErrorMessage, sdk, WS_BASE_URL } from '../../../../lib/sdk';
import { Card, FeedbackBanner, ServerCountdown, StatusBadge, WorkspaceBanner } from '../../../../components/ui/primitives';

export default function HackathonLivePage() {
  const { slug } = useParams<{ slug: string }>();
  const { locale, dict } = useApp();
  const [hackathon, setHackathon] = useState<HackathonPublicSummary | null>(null);
  const [participantLive, setParticipantLive] = useState<ParticipantLiveStatus | null>(null);
  const [organizerLive, setOrganizerLive] = useState<OrganizerLiveSummary | null>(null);
  const [supportList, setSupportList] = useState<SupportRequestItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!slug) return;
    let socket: Socket | null = null;

    void sdk.hackathons.getPublicBySlug(slug).then(async (h) => {
      setHackathon(h);
      const [pLive, oLive, sup] = await Promise.all([
        sdk.realtime.getParticipantLiveStatus(h.id).catch(() => null),
        sdk.realtime.getOrganizerLiveSummary(h.id).catch(() => null),
        sdk.support.listRequests(h.id).catch(() => []),
      ]);
      if (pLive) {
        setParticipantLive(pLive);
        setAnnouncements(pLive.announcements);
      }
      if (oLive) setOrganizerLive(oLive);
      setSupportList(sup);

      socket = io(`${WS_BASE_URL}/realtime`, { withCredentials: true });
      socket.on('connect', () => {
        socket?.emit('hackathon:join', { hackathonId: h.id });
      });
      socket.on('announcement:new', (ann: AnnouncementItem) => {
        setAnnouncements((prev) => [ann, ...prev]);
      });
      socket.on('hackathon:counters', (counters: OrganizerLiveSummary) => {
        setOrganizerLive(counters);
      });
      socket.on('support:created', (req: SupportRequestItem) => {
        setSupportList((prev) => [req, ...prev]);
      });
    });

    return () => {
      socket?.disconnect();
    };
  }, [slug]);

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hackathon || !participantLive) return;
    setFeedback(null);
    try {
      const created = await sdk.support.createRequest(hackathon.id, participantLive.participationId, {
        subject,
        message,
      });
      setSupportList((prev) => [created, ...prev]);
      setSubject('');
      setMessage('');
      setFeedback({ kind: 'success', text: 'Demande d’assistance envoyée aux mentors.' });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  if (!hackathon) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;

  const liveMilestone = participantLive?.nextMilestone ?? organizerLive?.nextMilestone ?? null;
  const serverTime = participantLive?.serverTimeUtc ?? organizerLive?.serverTimeUtc ?? new Date().toISOString();

  return (
    <div className="w-full space-y-6">
      <WorkspaceBanner
        eyebrow="Salle Live Temps Réel"
        title={dict.workspace.liveRoomTitle}
        subtitle={hackathon.title ?? hackathon.slug}
        icon={<Activity className="h-7 w-7" />}
        rightSlot={
          liveMilestone ? (
            <ServerCountdown serverTimeUtc={serverTime} targetAt={liveMilestone.at} label={liveMilestone.code} />
          ) : undefined
        }
      />

      <FeedbackBanner kind="warning" message={dict.workspace.rg63Notice} />
      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      {organizerLive && (
        <Card title="Compteurs en direct (Organisateur — SUI-02/03)">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            <div className="rounded-xl bg-[#F4FAF6] border border-[#CDE9D7] p-4"><p className="text-xs text-slate-500">Places occupées</p><p className="text-2xl font-black text-[#045D2F]">{organizerLive.counters.occupiedSpots}</p></div>
            <div className="rounded-xl bg-[#F4FAF6] border border-[#CDE9D7] p-4"><p className="text-xs text-slate-500">Liste d’attente</p><p className="text-2xl font-black text-[#0B1B2B]">{organizerLive.counters.waitlisted}</p></div>
            <div className="rounded-xl bg-[#F4FAF6] border border-[#CDE9D7] p-4"><p className="text-xs text-slate-500">Check-ins présentiel</p><p className="text-2xl font-black text-[#0B1B2B]">{organizerLive.counters.checkedInParticipants}</p></div>
            <div className="rounded-xl bg-[#F4FAF6] border border-[#CDE9D7] p-4"><p className="text-xs text-slate-500">Tickets support actifs</p><p className="text-2xl font-black text-[#926000]">{organizerLive.counters.activeSupportRequests}</p></div>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Annonces officielles">
          {announcements.length === 0 ? (
            <p className="text-sm text-slate-500">{dict.common.noData}</p>
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => {
                const tr = resolveTranslation(a.translations, locale, hackathon.primaryLanguage).item;
                return (
                  <div key={a.id} className="rounded-xl border border-slate-200 bg-[#FAFCFB] p-3.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0B1B2B]">{tr?.title ?? 'Annonce'}</span>
                      <StatusBadge label={a.target} tone={a.isPinned ? 'warning' : 'neutral'} />
                    </div>
                    <p className="mt-1 text-slate-700">{tr?.content}</p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card title={dict.workspace.supportRequestsTitle}>
          {participantLive && (
            <form onSubmit={handleSupportSubmit} className="mb-4 space-y-2.5 border-b border-slate-100 pb-4 text-sm">
              <input type="text" required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Sujet du blocage" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              <textarea required rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Décrivez votre besoin d’assistance" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-full bg-[#045D2F] px-4 py-2 text-xs font-bold text-white hover:bg-[#034724]">
                <Send className="h-3.5 w-3.5" />
                {dict.workspace.newSupportRequest}
              </button>
            </form>
          )}
          <div className="space-y-2.5 text-xs">
            {supportList.map((req) => (
              <div key={req.id} className="rounded-xl border border-slate-200 bg-[#FAFCFB] p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#0B1B2B]">{req.subject}</span>
                  <StatusBadge label={dict.enums.supportStatus[req.status] ?? req.status} tone={req.status === 'RESOLVED' ? 'success' : 'info'} />
                </div>
                <p className="text-slate-700">{req.message}</p>
                <div className="flex gap-2 pt-1">
                  {req.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = await sdk.support.claimRequest(hackathon.id, req.id);
                        setSupportList((prev) => prev.map((x) => (x.id === req.id ? updated : x)));
                      }}
                      className="rounded-full border border-slate-300 bg-white px-3 py-1 font-semibold hover:bg-slate-50"
                    >
                      Prendre en charge (Mentor)
                    </button>
                  )}
                  {req.status === 'IN_PROGRESS' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = await sdk.support.resolveRequest(hackathon.id, req.id, 'Résolu par mentor');
                        setSupportList((prev) => prev.map((x) => (x.id === req.id ? updated : x)));
                      }}
                      className="rounded-full bg-[#045D2F] px-3 py-1 font-semibold text-white"
                    >
                      Marquer résolu
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

