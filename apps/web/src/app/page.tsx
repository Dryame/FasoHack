'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate, resolveTranslation } from '@fasohack/i18n';
import { HackathonPublicSummary, HackathonStatus, sanitizeSafeUrl } from '@fasohack/shared';
import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  MapPin,
  Rocket,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { useApp } from '../lib/context/app-context';
import { sdk } from '../lib/sdk';
import { StatusBadge } from '../components/ui/primitives';

export default function HomePage() {
  const { locale, dict, user } = useApp();
  const [hackathons, setHackathons] = useState<HackathonPublicSummary[]>([]);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void sdk.hackathons
      .listPublic()
      .then((list) => setHackathons(list.slice(0, 6)))
      .catch(() => setHackathons([]))
      .finally(() => setLoading(false));
  }, []);

  const activeFeatured = hackathons[featuredIndex] ?? null;
  const featuredResolved = activeFeatured?.translations
    ? resolveTranslation(activeFeatured.translations, locale, activeFeatured.primaryLanguage).item
    : null;
  const featuredBanner = sanitizeSafeUrl(activeFeatured?.bannerUrl);

  const steps = locale === 'en'
    ? [
        { icon: Rocket, title: 'Discover', desc: 'upcoming hackathons' },
        { icon: Users, title: 'Register &', desc: 'collaborate in teams' },
        { icon: Trophy, title: 'Track your', desc: 'scores & rankings' },
        { icon: Bell, title: 'Receive', desc: 'targeted alerts' },
        { icon: ShieldCheck, title: 'Contribute to', desc: 'digital sovereignty' },
      ]
    : [
        { icon: Rocket, title: 'Découvrir', desc: 'des hackathons' },
        { icon: Users, title: "S'inscrire et", desc: 'participer' },
        { icon: Trophy, title: 'Suivre vos', desc: 'performances' },
        { icon: Bell, title: 'Recevoir des', desc: 'alertes' },
        { icon: ShieldCheck, title: 'Contribuer à la', desc: 'souveraineté numérique' },
      ];

  return (
    <div className="space-y-6">
      {/* Hero Banner fidèle à accueil.png */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-950/10 bg-white shadow-[0_14px_40px_rgba(4,93,47,0.08)]">
        <div className="grid lg:grid-cols-12 items-stretch min-h-[370px]">
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center relative z-10 bg-white/80">
            <div className="mb-4">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#BDE4CC] bg-[#E7F5EC] px-3.5 py-1 text-xs font-bold text-[#045D2F]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {locale === 'en' ? 'Digital Sovereignty • Burkina Faso' : 'Souveraineté Numérique'}
              </span>
            </div>

            <h1 className="space-y-1">
              <span className="block text-2xl sm:text-3xl font-extrabold text-[#0B1B2B]">
                {locale === 'en' ? 'Welcome to' : 'Bienvenue sur'}
              </span>
              <span className="block text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-none">
                <span className="text-[#045D2F]">Faso</span>
                <span className="text-[#F5B700]">Hack</span>
              </span>
            </h1>

            <p className="mt-4 max-w-lg text-sm sm:text-base text-slate-600 leading-relaxed">
              {dict.publicZone.heroSubtitle}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/hackathons"
                className="inline-flex items-center gap-2 rounded-full bg-[#045D2F] px-6 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#034724] transition"
              >
                <Rocket className="h-4 w-4 text-[#F5B700]" />
                <span>{dict.publicZone.browseHackathons}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={user ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 rounded-full border border-emerald-950/15 bg-white px-5 py-2.5 text-sm font-semibold text-[#045D2F] hover:bg-[#F4FAF6] transition"
              >
                <BookOpen className="h-4 w-4" />
                <span>{user ? dict.nav.dashboard : dict.publicZone.becomeOrganizer}</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[250px] lg:min-h-full overflow-hidden bg-[#EAF7EF]">
            <img
              src="/images/imaccueil.png"
              alt="Équipes de développeurs burkinabè sur FasoHack"
              className="h-full w-full object-cover object-center hero-image-fade"
            />
            {/* Rubans décoratifs vert & jaune Burkina Faso (sans masquer les visages) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 220 220"
              className="pointer-events-none absolute -bottom-2 -right-2 h-36 w-36 sm:h-48 sm:w-48"
            >
              <path d="M220 20 C170 110, 110 175, 10 220 L220 220 Z" fill="#045D2F" opacity="0.92" />
              <path d="M220 0 C165 95, 95 165, 0 210 L25 220 C115 172, 175 110, 220 35 Z" fill="#F5B700" />
            </svg>
          </div>
        </div>
      </section>

      {/* Bandeau 5 étapes */}
      <section className="rounded-2xl border border-emerald-950/10 bg-white px-5 py-4 shadow-[0_6px_24px_rgba(4,93,47,0.05)]">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 lg:divide-x divide-slate-100">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.title} className="flex items-center gap-3 lg:px-4 first:lg:pl-1">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E7F5EC] border border-[#BDE4CC] text-[#045D2F]">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="text-xs leading-snug">
                  <p className="font-bold text-[#0B1B2B]">{step.title}</p>
                  <p className="text-slate-600">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section basse : Hackathons à la une + Accès rapide */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-8 rounded-2xl border border-emerald-950/10 bg-white p-6 shadow-[0_8px_28px_rgba(4,93,47,0.05)] flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#0B1B2B] flex items-center gap-2">
              <Trophy className="h-5 w-5 text-[#045D2F]" />
              <span>{dict.publicZone.openRegistrations}</span>
            </h2>
            <Link href="/hackathons" className="text-xs font-bold text-[#045D2F] hover:underline">
              {dict.publicZone.browseHackathons} →
            </Link>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500 py-8 text-center">{dict.common.loading}</p>
          ) : !activeFeatured ? (
            <div className="rounded-xl bg-[#F4FAF6] p-6 text-sm text-slate-600 text-center">
              {dict.common.noData}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-5 sm:grid-cols-12 items-center rounded-2xl border border-slate-100 bg-[#FAFCFB] p-4">
                <div className="sm:col-span-5">
                  {featuredBanner ? (
                    <img
                      src={featuredBanner}
                      alt={activeFeatured.title ?? featuredResolved?.title ?? activeFeatured.slug}
                      className="h-40 w-full rounded-xl object-cover"
                    />
                  ) : (
                    <div className="h-40 w-full rounded-xl bg-gradient-to-br from-[#023B1E] via-[#045D2F] to-[#0B7A40] p-4 text-white flex flex-col justify-between fh-dot-grid">
                      <span className="inline-block w-fit rounded-full bg-[#F5B700] px-2.5 py-0.5 text-[11px] font-bold text-[#0B1B2B]">
                        {dict.enums.hackathonStatus[activeFeatured.status] ?? activeFeatured.status}
                      </span>
                      <div>
                        <p className="text-sm font-extrabold line-clamp-2">
                          {activeFeatured.title ?? featuredResolved?.title ?? activeFeatured.slug}
                        </p>
                        <p className="mt-1 text-[11px] font-semibold text-[#F5B700]">
                          FasoHack • {dict.brand.country}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-7 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      label={dict.enums.hackathonStatus[activeFeatured.status] ?? activeFeatured.status}
                      tone={activeFeatured.status === HackathonStatus.REGISTRATION_OPEN ? 'success' : 'info'}
                    />
                    <span className="text-xs font-medium text-slate-500">
                      {dict.enums.locationMode[activeFeatured.locationMode]}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-extrabold text-[#0B1B2B]">
                      {activeFeatured.title ?? featuredResolved?.title ?? activeFeatured.slug}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                      {activeFeatured.theme ?? featuredResolved?.theme ?? ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="space-y-1 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#045D2F]" />
                        <span>{formatOuagadougouDate(activeFeatured.startsAt, locale)}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#045D2F]" />
                        <span>{activeFeatured.location ?? dict.enums.locationMode[activeFeatured.locationMode]}</span>
                      </p>
                    </div>
                    <Link
                      href={`/hackathons/${activeFeatured.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B700] px-4 py-2 text-xs font-bold text-[#0B1B2B] hover:bg-[#E2A900] transition shadow-sm"
                    >
                      <span>{locale === 'en' ? 'View details' : "S'inscrire / Détails"}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>

              {hackathons.length > 1 && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  {hackathons.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={`Afficher hackathon ${idx + 1}`}
                      onClick={() => setFeaturedIndex(idx)}
                      className={`h-2 rounded-full transition-all ${
                        idx === featuredIndex ? 'w-7 bg-[#045D2F]' : 'w-2.5 bg-slate-300 hover:bg-[#045D2F]/50'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 rounded-2xl border border-emerald-950/10 bg-white p-6 shadow-[0_8px_28px_rgba(4,93,47,0.05)] flex flex-col justify-between space-y-4">
          <h2 className="text-lg font-extrabold text-[#0B1B2B] flex items-center gap-2">
            <Zap className="h-5 w-5 text-[#045D2F]" />
            <span>{locale === 'en' ? 'Quick access' : 'Accès rapide'}</span>
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <Link
              href={user ? '/dashboard' : '/login'}
              className="rounded-2xl bg-[#EEF8F2] border border-[#CDE9D7] p-4 flex flex-col items-center justify-center text-center gap-2 hover:bg-[#DFF2E7] transition"
            >
              <Trophy className="h-5 w-5 text-[#045D2F]" />
              <span className="text-xs font-bold text-[#0B1B2B]">
                {locale === 'en' ? 'My Hackathons' : 'Mes hackathons'}
              </span>
            </Link>
            <Link
              href={user ? '/profile' : '/login'}
              className="rounded-2xl bg-[#EEF8F2] border border-[#CDE9D7] p-4 flex flex-col items-center justify-center text-center gap-2 hover:bg-[#DFF2E7] transition"
            >
              <Bell className="h-5 w-5 text-[#045D2F]" />
              <span className="text-xs font-bold text-[#0B1B2B]">
                {locale === 'en' ? 'My Alerts' : 'Mes alertes'}
              </span>
            </Link>
            <Link
              href={user ? '/profile' : '/login'}
              className="rounded-2xl bg-[#EEF8F2] border border-[#CDE9D7] p-4 flex flex-col items-center justify-center text-center gap-2 hover:bg-[#DFF2E7] transition"
            >
              <UserCheck className="h-5 w-5 text-[#045D2F]" />
              <span className="text-xs font-bold text-[#0B1B2B]">
                {locale === 'en' ? 'My Profile' : 'Mon profil'}
              </span>
            </Link>
            <Link
              href="/hackathons"
              className="rounded-2xl bg-[#EEF8F2] border border-[#CDE9D7] p-4 flex flex-col items-center justify-center text-center gap-2 hover:bg-[#DFF2E7] transition"
            >
              <BarChart3 className="h-5 w-5 text-[#045D2F]" />
              <span className="text-xs font-bold text-[#0B1B2B]">
                {locale === 'en' ? 'Directory' : 'Catalogue'}
              </span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
