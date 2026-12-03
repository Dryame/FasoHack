'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate, resolveTranslation } from '@fasohack/i18n';
import {
  HackathonPublicSummary,
  HackathonStatus,
  LocationMode,
  ProfileType,
  sanitizeSafeUrl,
} from '@fasohack/shared';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { sdk } from '../../lib/sdk';
import { Card, StatusBadge } from '../../components/ui/primitives';

export default function HackathonsDirectoryPage() {
  const { locale, dict } = useApp();
  const [items, setItems] = useState<HackathonPublicSummary[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('');
  const [locationMode, setLocationMode] = useState<string>('');
  const [profile, setProfile] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await sdk.hackathons.listDirectory({
        search: search.trim() || undefined,
        status: (status as HackathonStatus) || undefined,
        locationMode: (locationMode as LocationMode) || undefined,
        profile: (profile as ProfileType) || undefined,
        page,
        limit: 9,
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

  const handleFilterChange = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
    setter(e.target.value);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-slate-900">{dict.nav.hackathons}</h1>
        <span className="text-xs font-medium text-slate-600">{total} {dict.common.resultsCount}</span>
      </div>

      <Card>
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              aria-label={dict.common.search}
              value={search}
              onChange={handleFilterChange(setSearch)}
              placeholder={dict.common.search}
              className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <select
            aria-label="Filtrer par statut"
            value={status}
            onChange={handleFilterChange(setStatus)}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">{dict.common.all} (Statut)</option>
            {Object.values(HackathonStatus)
              .filter((s) => s !== HackathonStatus.DRAFT)
              .map((s) => (
                <option key={s} value={s}>
                  {dict.enums.hackathonStatus[s] ?? s}
                </option>
              ))}
          </select>
          <select
            aria-label="Filtrer par format"
            value={locationMode}
            onChange={handleFilterChange(setLocationMode)}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">{dict.common.all} (Format)</option>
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
            className="rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">{dict.common.all} ({dict.auth.profileType})</option>
            {Object.values(ProfileType).map((p) => (
              <option key={p} value={p}>
                {dict.enums.profileType[p]}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading ? (
        <p className="text-sm text-slate-500">{dict.common.loading}</p>
      ) : items.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">{dict.common.noData}</p>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {items.map((h) => {
              const resolved = h.translations
                ? resolveTranslation(h.translations, locale, h.primaryLanguage).item
                : null;
              const safeBanner = sanitizeSafeUrl(h.bannerUrl);
              return (
                <Link
                  key={h.id}
                  href={`/hackathons/${h.slug}`}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-emerald-600 transition flex flex-col justify-between"
                >
                  <div>
                    {safeBanner && (
                      <img
                        src={safeBanner}
                        alt={h.title ?? resolved?.title ?? h.slug}
                        className="mb-3 h-32 w-full rounded-lg object-cover"
                      />
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge label={dict.enums.hackathonStatus[h.status] ?? h.status} tone="info" />
                      <span className="text-xs text-slate-500">{dict.enums.locationMode[h.locationMode]}</span>
                    </div>
                    <h2 className="mt-3 text-lg font-bold text-slate-900">
                      {h.title ?? resolved?.title ?? h.slug}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 line-clamp-2">
                      {h.theme ?? resolved?.theme ?? ''}
                    </p>
                  </div>
                  <p className="mt-4 text-xs text-slate-500">
                    {dict.publicZone.registrationDeadline} : {formatOuagadougouDate(h.registrationClosesAt, locale)}
                  </p>
                </Link>
              );
            })}
          </div>

          {totalPages > 1 && (
            <nav aria-label="Pagination" className="flex items-center justify-center gap-3 pt-2 text-xs">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-md border bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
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
                className="inline-flex items-center gap-1 rounded-md border bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                {dict.common.next}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
