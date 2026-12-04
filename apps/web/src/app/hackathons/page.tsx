'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate, resolveTranslation } from '@fasohack/i18n';
import {
  HackathonPublicSummary,
  HackathonStatus,
  LocationMode,
  ProfileType,
  sanitizeSafeUrl,
} from '@fasohack/shared';
import {
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  LayoutGrid,
  Lightbulb,
  MapPin,
  PlayCircle,
  Rocket,
  Search,
  ShieldCheck,
  Sprout,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { sdk } from '../../lib/sdk';
import { StatusBadge } from '../../components/ui/primitives';

const TILE_PALETTES = [
  { bg: 'from-[#D8F5E3] to-[#BCECD0]', text: 'text-[#045D2F]', icon: Rocket },
  { bg: 'from-[#DCEEFF] to-[#BFDFFF]', text: 'text-[#0E56A8]', icon: Lightbulb },
  { bg: 'from-[#EAE4FF] to-[#D4C7FE]', text: 'text-[#5432B3]', icon: ShieldCheck },
  { bg: 'from-[#FEF2D6] to-[#FCE2A6]', text: 'text-[#926000]', icon: Sprout },
  { bg: 'from-[#D7F5F2] to-[#B2EAE4]', text: 'text-[#0A6C64]', icon: Code2 },
  { bg: 'from-[#FFE2E8] to-[#FCC8D3]', text: 'text-[#A61D3D]', icon: BarChart3 },
];

type StatusBucket = '' | 'UPCOMING' | 'ONGOING' | 'FINISHED';

export default function HackathonsDirectoryPage() {
  const { locale, dict } = useApp();
  const [items, setItems] = useState<HackathonPublicSummary[]>([]);
  const [search, setSearch] = useState('');
  const [bucket, setBucket] = useState<StatusBucket>('');
  const [status, setStatus] = useState<string>('');
  const [locationMode, setLocationMode] = useState<string>('');
  const [profile, setProfile] = useState<string>('');
  const [sortBy, setSortBy] = useState<'RECENT' | 'START_ASC'>('RECENT');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await sdk.hackathons.listDirectory({
        search: search.trim() || undefined,
        status: (status as HackathonStatus) || undefined,
        locationMode: (locationMode as LocationMode) || undefined,
        profile: (profile as ProfileType) || undefined,
        page,
        limit: 12,
      });
      setItems(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch {
      setItems([]);
      setTotal(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [search, status, locationMode, profile, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFilterChange =
    (setter: (v: string) => void) =>
    (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
      setter(e.target.value);
      setPage(1);
    };

  const applyBucket = (next: StatusBucket) => {
    setBucket(next);
    setPage(1);
    if (next === 'UPCOMING') setStatus(HackathonStatus.REGISTRATION_OPEN);
    else if (next === 'ONGOING') setStatus(HackathonStatus.IN_PROGRESS);
    else if (next === 'FINISHED') setStatus(HackathonStatus.RESULTS_PUBLISHED);
    else setStatus('');
  };

  const visibleItems = useMemo(() => {
    const copy = [...items];
    if (sortBy === 'START_ASC') {
      copy.sort((a, b) => {
        const ta = a.startsAt ? new Date(a.startsAt).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.startsAt ? new Date(b.startsAt).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      });
    }
    return copy;
  }, [items, sortBy]);

  return (
    <div className="overflow-hidden rounded-3xl border border-emerald-950/10 bg-white shadow-[0_14px_40px_rgba(4,93,47,0.07)] grid lg:grid-cols-[270px_1fr]">
      {/* Colonne latérale vert profond fidèle à catalogue_hackathon.png */}
      <aside className="relative flex flex-col justify-between bg-gradient-to-b from-[#024B27] via-[#045D2F] to-[#02351B] p-7 text-white overflow-hidden">
        <div className="fh-dot-grid absolute inset-0 opacity-40 pointer-events-none" />
        <div className="relative z-10 space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold">
            <Trophy className="h-3.5 w-3.5 text-[#F5B700]" />
            <span>{dict.nav.hackathons}</span>
          </span>

          <h1 className="text-3xl font-black leading-tight tracking-tight">
            {locale === 'en' ? (
              <>
                Take on the <span className="text-[#F5B700]">digital challenges</span>
              </>
            ) : (
              <>
                Relevez les <span className="text-[#F5B700]">grands défis numériques</span>
              </>
            )}
          </h1>

          <p className="text-sm text-emerald-100/90 leading-relaxed">
            {locale === 'en'
              ? 'Join innovative hackathons across Burkina Faso, collaborate with talents and ship real impact.'
              : 'Participez à des hackathons innovants, collaborez avec des talents et donnez vie à vos idées.'}
          </p>

          <button
            type="button"
            onClick={() => searchInputRef.current?.focus()}
            className="inline-flex items-center gap-2 rounded-full bg-[#F5B700] px-5 py-2.5 text-xs font-extrabold text-[#0B1B2B] shadow hover:bg-[#E2A900] transition"
          >
            <span>{dict.publicZone.browseHackathons}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="relative z-10 mt-8 hidden lg:flex items-center justify-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white/10 border border-[#F5B700]/40 shadow-inner">
            <Trophy className="h-12 w-12 text-[#F5B700]" />
          </div>
        </div>

        <svg
          aria-hidden="true"
          viewBox="0 0 280 90"
          className="pointer-events-none absolute bottom-0 left-0 w-full h-16"
          preserveAspectRatio="none"
        >
          <path d="M0 70 Q 120 15 280 85 L280 90 L0 90 Z" fill="#F5B700" />
          <path d="M0 80 Q 130 35 280 90 L0 90 Z" fill="#FFFFFF" opacity="0.95" />
        </svg>
      </aside>

      {/* Zone catalogue principale */}
      <div className="bg-[#F7FBF9] p-6 sm:p-8 space-y-6 fh-dot-grid-light">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-[#0B1B2B]">{dict.nav.hackathons}</h2>
            <p className="mt-1 flex items-center gap-2 text-xs text-slate-600">
              <span className="inline-block h-0.5 w-6 rounded bg-[#045D2F]" />
              <span>
                {locale === 'en'
                  ? 'Discover all public hackathons and find your next challenge.'
                  : 'Découvrez tous les hackathons disponibles et trouvez celui qui vous correspond.'}{' '}
                ({total} {dict.common.resultsCount})
              </span>
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              aria-label={dict.common.search}
              value={search}
              onChange={handleFilterChange(setSearch)}
              placeholder={dict.common.search}
              className="w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm shadow-sm"
            />
          </div>
        </div>

        {/* Filtres pills + sélecteurs compacts */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyBucket('')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                bucket === '' && !status
                  ? 'bg-[#045D2F] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>{dict.common.all}</span>
            </button>
            <button
              type="button"
              onClick={() => applyBucket('UPCOMING')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                bucket === 'UPCOMING'
                  ? 'bg-[#045D2F] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>{locale === 'en' ? 'Open' : 'À venir / Ouverts'}</span>
            </button>
            <button
              type="button"
              onClick={() => applyBucket('ONGOING')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                bucket === 'ONGOING'
                  ? 'bg-[#045D2F] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>{locale === 'en' ? 'In progress' : 'En cours'}</span>
            </button>
            <button
              type="button"
              onClick={() => applyBucket('FINISHED')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                bucket === 'FINISHED'
                  ? 'bg-[#045D2F] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{locale === 'en' ? 'Completed' : 'Terminés'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filtrer par format"
              value={locationMode}
              onChange={handleFilterChange(setLocationMode)}
              className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700"
            >
              <option value="">Format : {dict.common.all}</option>
              {Object.values(LocationMode).map((m) => (
                <option key={m} value={m}>
                  {dict.enums.locationMode[m]}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrer par profil"
              value={profile}
              onChange={handleFilterChange(setProfile)}
              className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700"
            >
              <option value="">Profil : {dict.common.all}</option>
              {Object.values(ProfileType).map((p) => (
                <option key={p} value={p}>
                  {dict.enums.profileType[p]}
                </option>
              ))}
            </select>
            <select
              aria-label="Trier"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'RECENT' | 'START_ASC')}
              className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700"
            >
              <option value="RECENT">Trier : Plus récents</option>
              <option value="START_ASC">Trier : Date de début</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 py-8 text-center">{dict.common.loading}</p>
        ) : visibleItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            {dict.common.noData}
          </div>
        ) : (
          <>
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleItems.map((h, idx) => {
                const resolved = h.translations
                  ? resolveTranslation(h.translations, locale, h.primaryLanguage).item
                  : null;
                const safeBanner = sanitizeSafeUrl(h.bannerUrl);
                const palette = TILE_PALETTES[idx % TILE_PALETTES.length];
                const TileIcon = palette.icon;
                const statusTone =
                  h.status === HackathonStatus.REGISTRATION_OPEN
                    ? 'success'
                    : h.status === HackathonStatus.RESULTS_PUBLISHED || h.status === HackathonStatus.ARCHIVED
                      ? 'neutral'
                      : 'info';

                return (
                  <article
                    key={h.id}
                    className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-[0_6px_22px_rgba(4,93,47,0.05)] hover:shadow-md hover:border-[#045D2F]/35 transition flex gap-4 items-stretch"
                  >
                    <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-2xl overflow-hidden">
                      {safeBanner ? (
                        <img
                          src={safeBanner}
                          alt={h.title ?? resolved?.title ?? h.slug}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className={`h-full w-full bg-gradient-to-br ${palette.bg} flex items-center justify-center`}>
                          <TileIcon className={`h-10 w-10 ${palette.text}`} />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge label={dict.enums.hackathonStatus[h.status] ?? h.status} tone={statusTone} />
                          <span className="text-[11px] font-medium text-slate-500">
                            {dict.enums.locationMode[h.locationMode]}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-extrabold text-[#0B1B2B] truncate">
                          {h.title ?? resolved?.title ?? h.slug}
                        </h3>
                        <p className="text-xs text-slate-600 line-clamp-1">
                          {h.theme ?? resolved?.theme ?? ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-[#045D2F]" />
                          {formatOuagadougouDate(h.startsAt, locale)}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="h-3.5 w-3.5 text-[#045D2F]" />
                          {h.location ?? dict.enums.locationMode[h.locationMode]}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                          <Users className="h-3.5 w-3.5 text-[#045D2F]" />
                          {h.teamSizeMin ?? 1}–{h.teamSizeMax ?? '∞'} membres
                        </span>
                        <Link
                          href={`/hackathons/${h.slug}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#045D2F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#034724] transition"
                        >
                          <span>{locale === 'en' ? 'View details' : 'Voir détails'}</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {totalPages > 1 && (
              <nav aria-label="Pagination" className="flex items-center justify-center gap-3 pt-2 text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-full border bg-white px-4 py-1.5 font-semibold disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  {dict.common.previous}
                </button>
                <span className="font-semibold text-slate-700">
                  {dict.common.pageLabel} {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-full border bg-white px-4 py-1.5 font-semibold disabled:opacity-40"
                >
                  {dict.common.next}
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}
