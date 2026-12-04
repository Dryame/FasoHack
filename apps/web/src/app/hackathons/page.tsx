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
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Globe,
  LayoutGrid,
  MapPin,
  PlayCircle,
  Search,
  Users,
} from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { sdk } from '../../lib/sdk';
import { StatusBadge } from '../../components/ui/primitives';

type StatusBucket = '' | 'UPCOMING' | 'ONGOING' | 'FINISHED';

type HackathonWithOrg = HackathonPublicSummary & {
  organization?: { name?: string } | null;
};

export default function HackathonsDirectoryPage() {
  const { locale, dict } = useApp();
  const [items, setItems] = useState<HackathonWithOrg[]>([]);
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
      setItems(data.items as HackathonWithOrg[]);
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
    <div className="flex-1 w-full grid lg:grid-cols-[290px_1fr] xl:grid-cols-[310px_1fr]">
      <aside className="bg-gradient-to-b from-[#023B1E] via-[#045D2F] to-[#022E17] px-7 py-8 lg:py-10 text-white flex flex-col justify-between">
        <div className="space-y-5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#F5B700]">
            {dict.nav.hackathons}
          </p>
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
          <div className="h-1 w-12 rounded-full bg-[#F5B700]" />
          <p className="text-sm text-emerald-100/90 leading-relaxed">
            {locale === 'en'
              ? 'Join innovative hackathons across Burkina Faso, collaborate with talents and ship real impact.'
              : 'Participez à des hackathons innovants, collaborez avec des talents et donnez vie à vos idées.'}
          </p>
          <button
            type="button"
            onClick={() => searchInputRef.current?.focus()}
            className="inline-flex items-center gap-2 rounded-full bg-[#F5B700] px-5 py-2.5 text-xs font-extrabold text-[#0B1B2B] hover:bg-[#E2A900] transition shadow-sm"
          >
            <span>{dict.publicZone.browseHackathons}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="mt-8 pt-6 border-t border-white/10 text-xs text-emerald-100/80">
          {total} {dict.common.resultsCount} • {dict.brand.timezoneLabel}
        </p>
      </aside>

      <div className="bg-[#EAF4EE] px-4 py-6 sm:px-8 lg:px-10 lg:py-8 space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-black text-[#0B1B2B]">{dict.nav.hackathons}</h2>
            <p className="mt-1 text-xs text-slate-600">
              {locale === 'en'
                ? 'Discover all public hackathons and find your next challenge.'
                : 'Découvrez tous les hackathons disponibles et trouvez celui qui vous correspond.'}{' '}
              ({total} {dict.common.resultsCount})
            </p>
          </div>

          <div className="relative w-full md:w-80">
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

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-950/10 bg-white px-4 py-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyBucket('')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                bucket === '' && !status
                  ? 'bg-[#045D2F] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>{dict.common.all}</span>
            </button>
            <button
              type="button"
              onClick={() => applyBucket('UPCOMING')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                bucket === 'UPCOMING'
                  ? 'bg-[#045D2F] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>{locale === 'en' ? 'Open' : 'À venir'}</span>
            </button>
            <button
              type="button"
              onClick={() => applyBucket('ONGOING')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                bucket === 'ONGOING'
                  ? 'bg-[#045D2F] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>{locale === 'en' ? 'In progress' : 'En cours'}</span>
            </button>
            <button
              type="button"
              onClick={() => applyBucket('FINISHED')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                bucket === 'FINISHED'
                  ? 'bg-[#045D2F] text-white'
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
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700"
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
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700"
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
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700"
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
            <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
              {visibleItems.map((h) => {
                const resolved = h.translations
                  ? resolveTranslation(h.translations, locale, h.primaryLanguage).item
                  : null;
                const safeBanner = sanitizeSafeUrl(h.bannerUrl);
                const title = h.title ?? resolved?.title ?? h.slug;
                const theme = h.theme ?? resolved?.theme ?? 'Innovation Numérique';
                const isOpen = h.status === HackathonStatus.REGISTRATION_OPEN;
                const statusTone = isOpen
                  ? 'success'
                  : h.status === HackathonStatus.RESULTS_PUBLISHED || h.status === HackathonStatus.ARCHIVED
                    ? 'neutral'
                    : 'info';

                return (
                  <article
                    key={h.id}
                    className="group rounded-2xl border border-emerald-950/15 bg-white shadow-[0_10px_28px_rgba(4,93,47,0.08)] hover:shadow-[0_16px_36px_rgba(4,93,47,0.14)] hover:border-[#045D2F]/40 transition flex flex-col overflow-hidden"
                  >
                    {/* Bandeau architectural haute lisibilité (zéro sticker) */}
                    {safeBanner ? (
                      <div className="relative h-40 w-full overflow-hidden bg-[#023B1E]">
                        <img
                          src={safeBanner}
                          alt={title}
                          className="h-full w-full object-cover group-hover:scale-[1.02] transition duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#023B1E]/90 via-[#023B1E]/25 to-transparent" />
                        <div className="absolute top-3 left-4 right-4 flex items-center justify-between gap-2">
                          <StatusBadge label={dict.enums.hackathonStatus[h.status] ?? h.status} tone={statusTone} />
                          <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#0B1B2B]">
                            {dict.enums.locationMode[h.locationMode]}
                          </span>
                        </div>
                        <div className="absolute bottom-3 left-4 right-4 text-white">
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F5B700] truncate">
                            {theme}
                          </p>
                          <h3 className="text-base font-black leading-snug line-clamp-1">{title}</h3>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-gradient-to-br from-[#023B1E] via-[#045D2F] to-[#0A6F3B] p-5 text-white space-y-3 border-b-2 border-[#F5B700]/70">
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge label={dict.enums.hackathonStatus[h.status] ?? h.status} tone={statusTone} />
                          <span className="rounded-full bg-white/15 border border-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
                            {dict.enums.locationMode[h.locationMode]}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F5B700] truncate">
                            {theme}
                          </p>
                          <h3 className="text-lg font-black leading-snug line-clamp-2 min-h-[3rem]">
                            {title}
                          </h3>
                        </div>
                      </div>
                    )}

                    {/* Corps structuré 2x2 */}
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        {h.organization?.name && (
                          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#045D2F]">
                            <Building2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{h.organization.name}</span>
                          </p>
                        )}

                        <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F4FAF6] border border-[#D4EADF] p-3 text-xs">
                          <div className="space-y-0.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-[#045D2F]" />
                              {locale === 'en' ? 'Starts' : 'Début'}
                            </span>
                            <p className="font-bold text-[#0B1B2B] truncate">
                              {formatOuagadougouDate(h.startsAt, locale)}
                            </p>
                          </div>

                          <div className="space-y-0.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-[#045D2F]" />
                              {locale === 'en' ? 'Location' : 'Lieu'}
                            </span>
                            <p className="font-bold text-[#0B1B2B] truncate">
                              {h.location ?? dict.enums.locationMode[h.locationMode]}
                            </p>
                          </div>

                          <div className="space-y-0.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                              <Users className="h-3 w-3 text-[#045D2F]" />
                              {locale === 'en' ? 'Team size' : 'Équipe'}
                            </span>
                            <p className="font-bold text-[#0B1B2B]">
                              {h.teamSizeMin ?? 1}–{h.teamSizeMax ?? '∞'} membres
                            </p>
                          </div>

                          <div className="space-y-0.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                              <Globe className="h-3 w-3 text-[#045D2F]" />
                              {locale === 'en' ? 'Language' : 'Langue'}
                            </span>
                            <p className="font-bold text-[#0B1B2B]">
                              {h.primaryLanguage ?? 'FR'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {isOpen
                            ? locale === 'en' ? 'Open for registration' : 'Inscriptions ouvertes'
                            : dict.enums.hackathonStatus[h.status] ?? h.status}
                        </span>
                        <Link
                          href={`/hackathons/${h.slug}`}
                          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition shadow-sm ${
                            isOpen
                              ? 'bg-[#F5B700] text-[#0B1B2B] hover:bg-[#E2A900]'
                              : 'bg-[#045D2F] text-white hover:bg-[#034724]'
                          }`}
                        >
                          <span>{locale === 'en' ? 'Explore challenge' : 'Voir détails'}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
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

