'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate, resolveTranslation } from '@fasohack/i18n';
import { HackathonPublicSummary, HackathonStatus, sanitizeSafeUrl } from '@fasohack/shared';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  GraduationCap,
  Landmark,
  Layers,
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
import { PlatformFeedbackCard } from '../components/feedback/platform-feedback-card';
import { StatusBadge } from '../components/ui/primitives';

type HackathonWithOrg = HackathonPublicSummary & {
  organization?: {
    id: string;
    name: string;
    slug: string;
    type?: string;
    logoUrl?: string | null;
  } | null;
};

export default function HomePage() {
  const { locale, dict, user } = useApp();
  const [hackathons, setHackathons] = useState<HackathonWithOrg[]>([]);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void sdk.hackathons
      .listPublic()
      .then((list) => setHackathons((list as HackathonWithOrg[]).slice(0, 12)))
      .catch(() => setHackathons([]))
      .finally(() => setLoading(false));
  }, []);

  const featuredList = useMemo(() => hackathons.slice(0, 6), [hackathons]);
  const activeFeatured = featuredList[featuredIndex] ?? null;
  const featuredResolved = activeFeatured?.translations
    ? resolveTranslation(activeFeatured.translations, locale, activeFeatured.primaryLanguage).item
    : null;
  const featuredBanner = sanitizeSafeUrl(activeFeatured?.bannerUrl);

  const partnerOrgs = useMemo(() => {
    const seen = new Map<string, NonNullable<HackathonWithOrg['organization']>>();
    for (const h of hackathons) {
      if (h.organization && !seen.has(h.organization.id)) {
        seen.set(h.organization.id, h.organization);
      }
    }
    return Array.from(seen.values()).slice(0, 6);
  }, [hackathons]);

  const steps = locale === 'en'
    ? [
        { num: '01', icon: Rocket, title: 'Discover', desc: 'official hackathons' },
        { num: '02', icon: Users, title: 'Build a Team', desc: 'register & collaborate' },
        { num: '03', icon: Trophy, title: 'Ship & Compete', desc: 'track jury scores' },
        { num: '04', icon: Bell, title: 'Stay Alerted', desc: 'SMS, WhatsApp & Email' },
        { num: '05', icon: ShieldCheck, title: 'Build Impact', desc: 'for Burkina Faso' },
      ]
    : [
        { num: '01', icon: Rocket, title: 'Découvrir', desc: 'les hackathons officiels' },
        { num: '02', icon: Users, title: 'Former une équipe', desc: "s'inscrire et collaborer" },
        { num: '03', icon: Trophy, title: 'Livrer & Compétir', desc: 'suivre les scores jury' },
        { num: '04', icon: Bell, title: 'Rester alerté', desc: 'SMS, WhatsApp & E-mail' },
        { num: '05', icon: ShieldCheck, title: 'Créer l’impact', desc: 'souveraineté numérique' },
      ];

  const ecosystemPillars = locale === 'en'
    ? [
        {
          num: '01',
          icon: Landmark,
          title: 'Public Institutions',
          desc: 'Ministries, digital agencies and civic transformation programs.',
        },
        {
          num: '02',
          icon: GraduationCap,
          title: 'Universities & Schools',
          desc: 'Engineering faculties, research labs and campus tech clubs.',
        },
        {
          num: '03',
          icon: Layers,
          title: 'Incubators & Tech Hubs',
          desc: 'Mentors, prototyping labs and startup acceleration studios.',
        },
        {
          num: '04',
          icon: Building2,
          title: 'Industry & Sponsors',
          desc: 'FinTech, AgriTech, telecom operators and enterprise sponsors.',
        },
      ]
    : [
        {
          num: '01',
          icon: Landmark,
          title: 'Institutions Publiques',
          desc: 'Ministères, agences nationales et programmes civiques numériques.',
        },
        {
          num: '02',
          icon: GraduationCap,
          title: 'Universités & Écoles',
          desc: 'Filières d’ingénierie, laboratoires et clubs étudiants.',
        },
        {
          num: '03',
          icon: Layers,
          title: 'Incubateurs & Tech Hubs',
          desc: 'Mentors, espaces d’innovation et accélérateurs locaux.',
        },
        {
          num: '04',
          icon: Building2,
          title: 'Entreprises & Sponsors',
          desc: 'FinTech, AgriTech, opérateurs télécoms et partenaires privés.',
        },
      ];

  return (
    <div className="flex-1 w-full flex flex-col bg-[#EAF4EE]">
      {/* Hero à fort contraste : Vert Burkina profond + Photo nette et lumineuse */}
      <section className="w-full bg-gradient-to-br from-[#023B1E] via-[#045D2F] to-[#08703A] text-white border-b-4 border-[#F5B700]">
        <div className="w-full grid lg:grid-cols-12 items-center gap-8 px-4 py-10 sm:px-8 lg:px-12 lg:py-12">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-5">
            <span className="inline-flex items-center gap-2 w-fit rounded-full border border-[#F5B700]/40 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-[#F5B700]">
              <ShieldCheck className="h-4 w-4" />
              <span>{dict.brand.country} • {dict.brand.timezoneLabel}</span>
            </span>

            <h1 className="font-display space-y-1">
              <span className="block text-2xl sm:text-3xl font-bold text-emerald-100">
                {locale === 'en' ? 'Welcome to' : 'Bienvenue sur'}
              </span>
              <span className="block text-5xl sm:text-6xl font-black tracking-tight leading-none">
                <span className="text-white">Faso</span>
                <span className="text-[#F5B700]">Hack</span>
              </span>
            </h1>

            <div className="h-1 w-16 rounded-full bg-[#F5B700]" />

            <p className="max-w-xl text-sm sm:text-base text-emerald-50/90 leading-relaxed">
              {dict.publicZone.heroSubtitle}
            </p>

            <div className="pt-1 flex flex-wrap gap-3">
              <Link
                href="/hackathons"
                className="inline-flex items-center gap-2 rounded-full bg-[#F5B700] px-6 py-3 text-sm font-extrabold text-[#0B1B2B] hover:bg-[#E2A900] transition shadow-md"
              >
                <Rocket className="h-4 w-4" />
                <span>{dict.publicZone.browseHackathons}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={user ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-bold text-white hover:bg-white/20 transition"
              >
                <BookOpen className="h-4 w-4 text-[#F5B700]" />
                <span>{user ? dict.nav.dashboard : dict.publicZone.becomeOrganizer}</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="w-full overflow-hidden rounded-2xl border-2 border-white/25 bg-white p-1.5 shadow-[0_22px_50px_rgba(0,0,0,0.32)]">
              <img
                src="/images/imaccueil.png"
                alt="Participants FasoHack au Burkina Faso"
                className="w-full h-auto aspect-[16/9] rounded-xl object-cover object-center block"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Parcours en 5 étapes */}
      <div className="w-full px-4 py-8 sm:px-8 lg:px-12 space-y-8">
        <section className="w-full rounded-2xl border border-emerald-950/15 bg-white px-6 py-6 shadow-[0_10px_30px_rgba(4,93,47,0.08)]">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:divide-x divide-slate-200">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="flex items-center gap-3.5 lg:px-5 first:lg:pl-0">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#045D2F] text-[#F5B700] shadow-sm">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="text-xs leading-snug">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#045D2F]">
                      {step.num}
                    </p>
                    <p className="font-display font-extrabold text-[#0B1B2B] text-sm">{step.title}</p>
                    <p className="text-slate-600">{step.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Hackathons à la une + Accès rapide */}
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="lg:col-span-8 rounded-2xl border border-emerald-950/15 bg-white p-6 shadow-[0_10px_30px_rgba(4,93,47,0.08)] flex flex-col justify-between space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="font-display text-lg font-extrabold text-[#0B1B2B] flex items-center gap-2">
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
                <div className="grid gap-5 sm:grid-cols-12 items-center rounded-2xl border border-[#CBE4D4] bg-[#F4FAF6] p-4">
                  <div className="sm:col-span-5">
                    {featuredBanner ? (
                      <img
                        src={featuredBanner}
                        alt={activeFeatured.title ?? featuredResolved?.title ?? activeFeatured.slug}
                        className="h-44 w-full rounded-xl object-cover"
                      />
                    ) : (
                      <div className="h-44 w-full rounded-xl bg-gradient-to-br from-[#023B1E] via-[#045D2F] to-[#0B7A40] p-5 text-white flex flex-col justify-between">
                        <span className="text-xs font-bold text-[#F5B700]">
                          {dict.enums.hackathonStatus[activeFeatured.status] ?? activeFeatured.status}
                        </span>
                        <div>
                          <p className="font-display text-base font-extrabold line-clamp-2">
                            {activeFeatured.title ?? featuredResolved?.title ?? activeFeatured.slug}
                          </p>
                          <p className="mt-1 text-xs text-emerald-100/85">
                            {activeFeatured.location ?? dict.enums.locationMode[activeFeatured.locationMode]}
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
                      <span className="text-xs font-semibold text-slate-600">
                        {dict.enums.locationMode[activeFeatured.locationMode]}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-display text-xl font-extrabold text-[#0B1B2B]">
                        {activeFeatured.title ?? featuredResolved?.title ?? activeFeatured.slug}
                      </h3>
                      <p className="mt-1 text-sm text-slate-700 line-clamp-2">
                        {activeFeatured.theme ?? featuredResolved?.theme ?? ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="space-y-1 text-xs text-slate-700">
                        <p className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#045D2F]" />
                          <span className="font-mono">{formatOuagadougouDate(activeFeatured.startsAt, locale)}</span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#045D2F]" />
                          <span>{activeFeatured.location ?? dict.enums.locationMode[activeFeatured.locationMode]}</span>
                        </p>
                      </div>
                      <Link
                        href={`/hackathons/${activeFeatured.slug}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B700] px-5 py-2.5 text-xs font-extrabold text-[#0B1B2B] hover:bg-[#E2A900] transition shadow-sm"
                      >
                        <span>{locale === 'en' ? 'View details' : "S'inscrire / Détails"}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>

                {featuredList.length > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {featuredList.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={`Afficher hackathon ${idx + 1}`}
                        onClick={() => setFeaturedIndex(idx)}
                        className={`h-2.5 rounded-full transition-all ${
                          idx === featuredIndex ? 'w-8 bg-[#045D2F]' : 'w-2.5 bg-slate-300 hover:bg-[#045D2F]/50'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="lg:col-span-4 rounded-2xl border border-emerald-950/15 bg-[#023B1E] p-6 text-white shadow-[0_10px_30px_rgba(4,93,47,0.12)] flex flex-col justify-between space-y-4">
            <h2 className="font-display text-lg font-extrabold flex items-center gap-2">
              <Zap className="h-5 w-5 text-[#F5B700]" />
              <span>{locale === 'en' ? 'Quick access' : 'Accès rapide'}</span>
            </h2>

            <div className="grid grid-cols-2 gap-3 flex-1">
              <Link
                href={user ? '/dashboard' : '/login'}
                className="rounded-2xl bg-white/10 border border-white/15 p-4 flex flex-col items-center justify-center text-center gap-2 hover:bg-white/20 transition"
              >
                <Trophy className="h-5 w-5 text-[#F5B700]" />
                <span className="text-xs font-bold text-white">
                  {locale === 'en' ? 'My Hackathons' : 'Mes hackathons'}
                </span>
              </Link>
              <Link
                href={user ? '/profile' : '/login'}
                className="rounded-2xl bg-white/10 border border-white/15 p-4 flex flex-col items-center justify-center text-center gap-2 hover:bg-white/20 transition"
              >
                <Bell className="h-5 w-5 text-[#F5B700]" />
                <span className="text-xs font-bold text-white">
                  {locale === 'en' ? 'My Alerts' : 'Mes alertes'}
                </span>
              </Link>
              <Link
                href={user ? '/teams' : '/login'}
                className="rounded-2xl bg-white/10 border border-white/15 p-4 flex flex-col items-center justify-center text-center gap-2 hover:bg-white/20 transition"
              >
                <UserCheck className="h-5 w-5 text-[#F5B700]" />
                <span className="text-xs font-bold text-white">
                  {locale === 'en' ? 'My Teams' : 'Mes équipes'}
                </span>
              </Link>
              <Link
                href="/hackathons"
                className="rounded-2xl bg-[#F5B700] p-4 flex flex-col items-center justify-center text-center gap-2 text-[#0B1B2B] hover:bg-[#E2A900] transition"
              >
                <BarChart3 className="h-5 w-5" />
                <span className="text-xs font-extrabold">
                  {locale === 'en' ? 'Directory' : 'Catalogue'}
                </span>
              </Link>
            </div>
          </section>
        </div>

        {/* Section Partenaires & Écosystème structurée en deux niveaux clairs */}
        <section className="rounded-2xl border border-emerald-950/15 bg-white p-6 sm:p-8 shadow-[0_10px_30px_rgba(4,93,47,0.08)] space-y-7">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#045D2F]">
                {locale === 'en' ? 'Burkina Faso Innovation Network' : 'Écosystème & Partenaires'}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-[#0B1B2B]">
                {locale === 'en'
                  ? 'Partners & Organizing Institutions'
                  : 'Nos partenaires & organisations engagées'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {locale === 'en'
                  ? 'Institutions, universities, tech hubs and private sponsors uniting to launch national challenges.'
                  : 'Institutions, universités, incubateurs et entreprises mobilisés pour co-construire les défis numériques nationaux.'}
              </p>
            </div>
            <Link
              href={user ? '/organizer' : '/register'}
              className="inline-flex items-center gap-2 rounded-full bg-[#045D2F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#034724] transition shadow-sm"
            >
              <span>{locale === 'en' ? 'Become an organizer partner' : 'Devenir partenaire organisateur'}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#F5B700]" />
            </Link>
          </div>

          {partnerOrgs.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-700">
                  {locale === 'en' ? 'Active organizing partners' : 'Organisations partenaires actives'}
                </h3>
                <span className="font-mono text-xs font-bold text-[#045D2F] bg-[#EAF7EF] border border-[#CBE4D4] rounded-full px-3 py-0.5">
                  {partnerOrgs.length}
                </span>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {partnerOrgs.map((org) => {
                  const safeLogo = sanitizeSafeUrl(org.logoUrl);
                  const typeLabel =
                    (org.type && dict.enums.organizationType[org.type]) ||
                    (locale === 'en' ? 'Official partner' : 'Partenaire officiel');
                  return (
                    <Link
                      key={org.id}
                      href={`/organizations/${org.slug}`}
                      className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#FAFCFB] p-4 hover:border-[#045D2F]/50 hover:bg-[#F4FAF6] transition"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        {safeLogo ? (
                          <img
                            src={safeLogo}
                            alt={org.name}
                            className="h-12 w-12 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#045D2F] font-display text-sm font-black text-[#F5B700]">
                            {org.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-display font-extrabold text-sm text-[#0B1B2B] truncate group-hover:text-[#045D2F]">
                            {org.name}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-600 truncate">{typeLabel}</p>
                        </div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-[#045D2F] transition" />
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-3 pt-1">
            <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-700">
              {locale === 'en' ? 'Ecosystem pillars' : 'Piliers de notre réseau'}
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {ecosystemPillars.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <article
                    key={pillar.num}
                    className="rounded-2xl border border-[#CBE4D4] border-t-4 border-t-[#045D2F] bg-[#F4FAF6] p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#045D2F] text-[#F5B700] shadow-sm">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="font-mono text-xs font-bold text-[#045D2F]/60">{pillar.num}</span>
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-display text-base font-extrabold text-[#0B1B2B]">{pillar.title}</h4>
                      <p className="text-xs text-slate-700 leading-relaxed">{pillar.desc}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Feedback utilisateur placé sur la page */}
        <PlatformFeedbackCard />
      </div>
    </div>
  );
}
