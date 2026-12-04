'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate } from '@fasohack/i18n';
import { GlobalRole, InboxNotificationItem, ParticipationHistoryItem } from '@fasohack/shared';
import {
  Activity,
  ArrowRight,
  Bell,
  Briefcase,
  CheckCheck,
  CheckCircle2,
  FolderGit2,
  LayoutDashboard,
  Lock,
  Scale,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { sdk } from '../../lib/sdk';
import { PlatformFeedbackCard } from '../../components/feedback/platform-feedback-card';
import { Card, StatusBadge, WorkspaceBanner } from '../../components/ui/primitives';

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

  const unreadCount = inbox.filter((n) => !n.readAt).length;
  const activeCount = history.length;
  const submittedCount = history.filter(
    (h) => h.participation.submissionStatus === 'SUBMITTED' || h.participation.submissionStatus === 'LOCKED',
  ).length;
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || dict.nav.profile;
  const isOrganizer = user.globalRole === GlobalRole.CLIENT_ADMIN || user.globalRole === GlobalRole.SUPER_ADMIN;
  const isSuperAdmin = user.globalRole === GlobalRole.SUPER_ADMIN;

  return (
    <div className="w-full space-y-6">
      <WorkspaceBanner
        eyebrow={`${dict.enums.profileType[user.profileType] ?? user.profileType} • ${user.globalRole}`}
        title={`Bonjour ${fullName}`}
        subtitle="Pilotez vos participations, accédez à vos dépôts de projets et suivez vos notifications officielles."
        icon={<LayoutDashboard className="h-7 w-7" />}
        rightSlot={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/hackathons"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B700] px-4 py-2 text-xs font-extrabold text-[#0B1B2B] hover:bg-[#E2A900] transition shadow-sm"
            >
              <Trophy className="h-4 w-4" />
              <span>{dict.nav.hackathons}</span>
            </Link>
            <Link
              href="/teams"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#045D2F] hover:bg-[#EAF7EF] transition shadow-sm"
            >
              <Users className="h-4 w-4" />
              <span>{dict.nav.teams}</span>
            </Link>
          </div>
        }
      />

      {/* Rangée d'indicateurs homogènes */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-emerald-950/10 border-l-4 border-l-[#045D2F] bg-white p-5 shadow-sm flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Participations</p>
            <p className="mt-1 font-mono text-3xl font-bold text-[#0B1B2B] tabular-nums">{activeCount}</p>
            <p className="mt-1 text-xs font-semibold text-[#045D2F]">{submittedCount} projet(s) soumis</p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF7EF] text-[#045D2F]">
            <Trophy className="h-5 w-5" />
          </span>
        </div>

        <div className="rounded-2xl border border-emerald-950/10 border-l-4 border-l-[#F5B700] bg-white p-5 shadow-sm flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Notifications non lues</p>
            <p className="mt-1 font-mono text-3xl font-bold text-[#0B1B2B] tabular-nums">{unreadCount}</p>
            <p className="mt-1 text-xs text-slate-600">Sur {inbox.length} message(s) reçu(s)</p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3D9] text-[#926000]">
            <Bell className="h-5 w-5" />
          </span>
        </div>

        <div className="rounded-2xl border border-emerald-950/10 border-l-4 border-l-[#0B1B2B] bg-white p-5 shadow-sm flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Protection 2FA</p>
            <p className="mt-1 font-display text-xl font-black text-[#0B1B2B]">
              {user.twoFactorEnabled ? 'Activée' : 'À configurer'}
            </p>
            <Link href="/profile" className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#045D2F] hover:underline">
              <span>Paramètres sécurité</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#0B1B2B]">
            <ShieldCheck className="h-5 w-5" />
          </span>
        </div>

        <div className="rounded-2xl border border-emerald-950/10 border-l-4 border-l-[#08733B] bg-white p-5 shadow-sm flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Profil actif</p>
            <p className="mt-1 font-display text-xl font-black text-[#0B1B2B] truncate">
              {dict.enums.profileType[user.profileType] ?? user.profileType}
            </p>
            <p className="mt-1 text-xs text-slate-600 truncate">{user.city || 'Ouagadougou, Burkina Faso'}</p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF7EF] text-[#045D2F]">
            <UserCheck className="h-5 w-5" />
          </span>
        </div>
      </div>

      {/* Cockpit asymétrique : Workflow principal à gauche, Flux d'alertes & état à droite */}
      <div className="grid gap-6 xl:grid-cols-12 items-start">
        {/* Colonne principale */}
        <div className="xl:col-span-8 space-y-6">
          <Card
            title="Mes participations & espaces projets"
            subtitle="Accès direct aux dépôts de livrables et aux salles temps réel"
          >
            {history.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-emerald-950/20 bg-[#F4FAF6] p-8 text-center space-y-3">
                <Trophy className="h-9 w-9 mx-auto text-[#045D2F]" />
                <div className="space-y-1">
                  <p className="font-display text-base font-extrabold text-[#0B1B2B]">
                    Aucune participation enregistrée pour le moment
                  </p>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    Explorez le catalogue des hackathons ou créez votre équipe pour démarrer votre premier projet.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                  <Link
                    href="/hackathons"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#045D2F] px-5 py-2 text-xs font-bold text-white hover:bg-[#034724]"
                  >
                    <span>{dict.publicZone.browseHackathons}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href="/teams"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#045D2F]/30 bg-white px-5 py-2 text-xs font-bold text-[#045D2F] hover:bg-[#EAF7EF]"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>{dict.workspace.createTeam}</span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((item) => {
                  const p = item.participation;
                  const hTitle =
                    item.hackathon.translations.find((t) => t.language.toLowerCase() === locale)?.title ??
                    item.hackathon.translations[0]?.title ??
                    item.hackathon.slug;

                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-[#FAFCFB] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#045D2F]/40 transition"
                    >
                      <div className="space-y-2 min-w-0">
                        <Link
                          href={`/hackathons/${item.hackathon.slug}`}
                          className="font-display text-base sm:text-lg font-extrabold text-[#0B1B2B] hover:text-[#045D2F] block truncate"
                        >
                          {hTitle}
                        </Link>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 font-semibold text-slate-700">
                            <Users className="h-3.5 w-3.5 text-[#045D2F]" />
                            {p.team.name}
                          </span>
                          <StatusBadge label={dict.enums.participationStatus[p.status] ?? p.status} tone="info" />
                          <StatusBadge
                            label={dict.enums.submissionStatus[p.submissionStatus] ?? p.submissionStatus}
                            tone={p.submissionStatus === 'SUBMITTED' || p.submissionStatus === 'LOCKED' ? 'success' : 'neutral'}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link
                          href={`/hackathons/${item.hackathon.slug}/live`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#045D2F]/30 bg-white px-4 py-2 text-xs font-bold text-[#045D2F] hover:bg-[#EAF7EF] transition"
                        >
                          <Activity className="h-3.5 w-3.5" />
                          <span>Live</span>
                        </Link>
                        <Link
                          href={`/workspace/participations/${p.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#045D2F] px-4 py-2 text-xs font-bold text-white hover:bg-[#034724] transition"
                        >
                          <FolderGit2 className="h-3.5 w-3.5" />
                          <span>{dict.workspace.projectWorkspace}</span>
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </Card>

          <Card
            title="Centre de commande"
            subtitle="Accédez rapidement aux modules autorisés selon votre rôle"
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              <Link
                href="/hackathons"
                className="group rounded-2xl border border-[#CBE4D4] bg-[#F4FAF6] p-4 space-y-2 hover:border-[#045D2F] hover:bg-[#EAF7EF] transition"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#045D2F] text-[#F5B700]">
                  <Trophy className="h-4 w-4" />
                </span>
                <p className="font-display text-sm font-extrabold text-[#0B1B2B]">{dict.nav.hackathons}</p>
                <p className="text-slate-600">Parcourir et s’inscrire aux compétitions</p>
              </Link>

              <Link
                href="/teams"
                className="group rounded-2xl border border-[#CBE4D4] bg-[#F4FAF6] p-4 space-y-2 hover:border-[#045D2F] hover:bg-[#EAF7EF] transition"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#045D2F] text-white">
                  <Users className="h-4 w-4" />
                </span>
                <p className="font-display text-sm font-extrabold text-[#0B1B2B]">{dict.nav.teams}</p>
                <p className="text-slate-600">Créer des équipes et gérer les invitations</p>
              </Link>

              <Link
                href="/profile"
                className="group rounded-2xl border border-[#CBE4D4] bg-[#F4FAF6] p-4 space-y-2 hover:border-[#045D2F] hover:bg-[#EAF7EF] transition"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#045D2F] text-white">
                  <Bell className="h-4 w-4" />
                </span>
                <p className="font-display text-sm font-extrabold text-[#0B1B2B]">{dict.nav.profile}</p>
                <p className="text-slate-600">Canaux SMS / WhatsApp, 2FA & opportunités</p>
              </Link>

              <Link
                href="/jury"
                className="group rounded-2xl border border-[#CBE4D4] bg-[#F4FAF6] p-4 space-y-2 hover:border-[#045D2F] hover:bg-[#EAF7EF] transition"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1B2B] text-[#F5B700]">
                  <Scale className="h-4 w-4" />
                </span>
                <p className="font-display text-sm font-extrabold text-[#0B1B2B]">{dict.nav.jury}</p>
                <p className="text-slate-600">Évaluer les projets assignés en délibération</p>
              </Link>

              {isOrganizer && (
                <Link
                  href="/organizer"
                  className="group rounded-2xl border border-[#CBE4D4] bg-[#F4FAF6] p-4 space-y-2 hover:border-[#045D2F] hover:bg-[#EAF7EF] transition"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5B700] text-[#0B1B2B]">
                    <Briefcase className="h-4 w-4" />
                  </span>
                  <p className="font-display text-sm font-extrabold text-[#0B1B2B]">{dict.nav.organizer}</p>
                  <p className="text-slate-600">Configurer organisations, jurys & résultats</p>
                </Link>
              )}

              {isSuperAdmin && (
                <Link
                  href="/admin"
                  className="group rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-2 hover:border-rose-400 hover:bg-rose-50 transition"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-rose-700 text-white">
                    <Lock className="h-4 w-4" />
                  </span>
                  <p className="font-display text-sm font-extrabold text-rose-950">{dict.nav.admin}</p>
                  <p className="text-rose-800">Audit, modération, télémétrie & maintenance</p>
                </Link>
              )}
            </div>
          </Card>

          <PlatformFeedbackCard compact />
        </div>

        {/* Colonne latérale droite */}
        <aside className="xl:col-span-4 space-y-6">
          <Card
            title={dict.workspace.notificationsTitle}
            subtitle={`${unreadCount} non lue(s) sur ${inbox.length}`}
          >
            {inbox.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">{dict.common.noData}</p>
            ) : (
              <ul className="space-y-2.5 text-xs max-h-[460px] overflow-y-auto pr-1">
                {inbox.slice(0, 12).map((n) => (
                  <li
                    key={n.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      n.readAt ? 'bg-white border-slate-200' : 'bg-[#EAF7EF] border-[#9FD7B5]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display font-bold text-[#0B1B2B] flex items-center gap-1.5">
                        <Bell className={`h-3.5 w-3.5 shrink-0 ${n.readAt ? 'text-slate-400' : 'text-[#045D2F]'}`} />
                        <span>{n.subject ?? n.eventType}</span>
                      </span>
                      {!n.readAt && (
                        <button
                          type="button"
                          onClick={async () => {
                            await sdk.notifications.markAsRead(n.id);
                            setInbox((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#045D2F] border border-[#BDE4CC] hover:bg-[#045D2F] hover:text-white transition shrink-0"
                        >
                          <CheckCheck className="h-3 w-3" />
                          <span>Lu</span>
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 text-slate-700 leading-relaxed">{n.body}</p>
                    <p className="mt-1.5 font-mono text-[10px] text-slate-400">
                      {formatOuagadougouDate(n.createdAt, locale)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <section className="rounded-2xl bg-[#023B1E] p-6 text-white shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#F5B700]">
                Conformité & Préparation
              </p>
              <ShieldCheck className="h-4 w-4 text-[#F5B700]" />
            </div>
            <h3 className="font-display text-lg font-extrabold">Votre état de préparation</h3>
            <ul className="space-y-2.5 text-xs">
              <li className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2.5">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#F5B700]" />
                  <span>Identité & Profil</span>
                </span>
                <span className="font-bold text-emerald-100">Actif</span>
              </li>
              <li className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2.5">
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#F5B700]" />
                  <span>Double facteur (2FA)</span>
                </span>
                <span className={`font-bold ${user.twoFactorEnabled ? 'text-emerald-200' : 'text-[#F5B700]'}`}>
                  {user.twoFactorEnabled ? 'Activé' : 'Recommandé'}
                </span>
              </li>
              <li className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2.5">
                <span className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[#F5B700]" />
                  <span>Compétitions actives</span>
                </span>
                <span className="font-mono font-bold text-white">{activeCount}</span>
              </li>
            </ul>
            <Link
              href="/profile"
              className="block w-full text-center rounded-full bg-[#F5B700] py-2.5 text-xs font-extrabold text-[#0B1B2B] hover:bg-[#E2A900] transition"
            >
              Configurer alertes & sécurité
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
