'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate, resolveTranslation } from '@fasohack/i18n';
import { HackathonPublicSummary, HackathonStatus } from '@fasohack/shared';
import { Calendar, MapPin, ShieldCheck, Trophy, Users } from 'lucide-react';
import { useApp } from '../lib/context/app-context';
import { sdk } from '../lib/sdk';
import { Card, StatusBadge } from '../components/ui/primitives';

export default function HomePage() {
  const { locale, dict } = useApp();
  const [hackathons, setHackathons] = useState<HackathonPublicSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void sdk.hackathons
      .listPublic()
      .then((list) => setHackathons(list.slice(0, 6)))
      .catch(() => setHackathons([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 p-8 text-white shadow-lg sm:p-12">
        <div className="max-w-3xl space-y-5">
          <span className="inline-flex items-center gap-2 rounded-md bg-white/10 px-3 py-1 text-xs font-semibold text-amber-300">
            <ShieldCheck className="h-4 w-4" />
            {dict.brand.country} — {dict.brand.timezoneLabel}
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {dict.publicZone.heroTitle}
          </h1>
          <p className="text-base text-emerald-100 sm:text-lg">
            {dict.publicZone.heroSubtitle}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/hackathons"
              className="rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
            >
              {dict.publicZone.browseHackathons}
            </Link>
            <Link
              href="/register"
              className="rounded-lg border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
            >
              {dict.publicZone.becomeOrganizer}
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Card title="Écosystème inclusif">
          <p className="text-sm text-slate-600 flex items-start gap-2">
            <Users className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
            <span>Étudiants, élèves, autodidactes et startups réunis sur une même plateforme souveraine.</span>
          </p>
        </Card>
        <Card title="Suivi en direct & Mentors">
          <p className="text-sm text-slate-600 flex items-start gap-2">
            <Calendar className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
            <span>Chronologie synchronisée à l’heure de Ouagadougou, annonces ciblées et assistance mentorée.</span>
          </p>
        </Card>
        <Card title="Évaluation impartiale">
          <p className="text-sm text-slate-600 flex items-start gap-2">
            <Trophy className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <span>Notation pondérée avec quorum, bris d’égalité déterministe et publication à 2 niveaux.</span>
          </p>
        </Card>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">{dict.publicZone.openRegistrations}</h2>
          <Link href="/hackathons" className="text-sm font-semibold text-emerald-700 hover:underline">
            {dict.publicZone.browseHackathons} →
          </Link>
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">{dict.common.loading}</p>
        ) : hackathons.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-600">{dict.common.noData}</p>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {hackathons.map((h) => {
              const resolved = h.translations
                ? resolveTranslation(h.translations, locale, h.primaryLanguage).item
                : null;
              const title = h.title ?? resolved?.title ?? h.slug;
              const theme = h.theme ?? resolved?.theme ?? '';
              return (
                <Link
                  key={h.id}
                  href={`/hackathons/${h.slug}`}
                  className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-500"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge
                      label={dict.enums.hackathonStatus[h.status] ?? h.status}
                      tone={h.status === HackathonStatus.REGISTRATION_OPEN ? 'success' : 'info'}
                    />
                    <span className="text-xs text-slate-500">{dict.enums.locationMode[h.locationMode]}</span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-slate-900 group-hover:text-emerald-700">
                    {title}
                  </h3>
                  {theme && <p className="mt-1 text-sm text-slate-600 line-clamp-2">{theme}</p>}
                  <div className="mt-4 space-y-1 text-xs text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{h.location ?? dict.enums.locationMode[h.locationMode]}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{formatOuagadougouDate(h.startsAt, locale)}</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
