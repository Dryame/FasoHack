'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { GlobalRole } from '@fasohack/shared';
import { Globe, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { sdk } from '../../lib/sdk';
import { FeedbackBanner } from '../ui/primitives';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { locale, dict, setLocale, user, logout, platformStatus, isOnline } = useApp();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === 'undefined' || !pathname) return;
    const navEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const loadMs = navEntry && navEntry.domContentLoadedEventEnd > 0
      ? Math.round(navEntry.domContentLoadedEventEnd)
      : Math.round(performance.now());
    const deviceType = window.innerWidth < 768 ? 'MOBILE' : 'DESKTOP';
    void sdk.admin.recordUxTelemetry(pathname, Math.min(loadMs, 60000), deviceType).catch(() => undefined);
  }, [pathname]);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState('UX');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackMsg.trim()) return;
    await sdk.admin.submitFeedback(feedbackCategory, feedbackMsg.trim());
    setFeedbackMsg('');
    setFeedbackSent(true);
    window.setTimeout(() => {
      setFeedbackSent(false);
      setFeedbackOpen(false);
    }, 1500);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-emerald-800 focus:px-4 focus:py-2 focus:text-white"
      >
        {dict.nav.skipToContent}
      </a>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 font-bold text-emerald-800 text-lg">
              <ShieldCheck className="h-6 w-6 text-amber-500" />
              <span>{dict.brand.name}</span>
            </Link>
            <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-4 text-sm font-medium">
              <Link href="/hackathons" className="text-slate-700 hover:text-emerald-700">
                {dict.nav.hackathons}
              </Link>
              {user && (
                <>
                  <Link href="/dashboard" className="text-slate-700 hover:text-emerald-700">
                    {dict.nav.dashboard}
                  </Link>
                  <Link href="/teams" className="text-slate-700 hover:text-emerald-700">
                    {dict.nav.teams}
                  </Link>
                  <Link href="/profile" className="text-slate-700 hover:text-emerald-700">
                    {dict.nav.profile}
                  </Link>
                  <Link href="/jury" className="text-slate-700 hover:text-emerald-700">
                    {dict.nav.jury}
                  </Link>
                  {(user.globalRole === GlobalRole.CLIENT_ADMIN || user.globalRole === GlobalRole.SUPER_ADMIN) && (
                    <Link href="/organizer" className="text-slate-700 hover:text-emerald-700">
                      {dict.nav.organizer}
                    </Link>
                  )}
                  {user.globalRole === GlobalRole.SUPER_ADMIN && (
                    <Link href="/admin" className="text-rose-700 hover:text-rose-800 font-semibold">
                      {dict.nav.admin}
                    </Link>
                  )}
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')}
              aria-label="Changer de langue"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{locale.toUpperCase()}</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{dict.nav.logout}</span>
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  href="/login"
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {dict.nav.login}
                </Link>
                <Link
                  href="/register"
                  className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  {dict.nav.register}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Menu"
              className="md:hidden rounded-md p-1.5 text-slate-700 hover:bg-slate-100"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2 text-sm">
            <Link href="/hackathons" onClick={() => setMobileOpen(false)} className="block py-1 font-medium">
              {dict.nav.hackathons}
            </Link>
            {user ? (
              <>
                <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="block py-1">
                  {dict.nav.dashboard}
                </Link>
                <Link href="/teams" onClick={() => setMobileOpen(false)} className="block py-1">
                  {dict.nav.teams}
                </Link>
                <Link href="/profile" onClick={() => setMobileOpen(false)} className="block py-1">
                  {dict.nav.profile}
                </Link>
                <Link href="/organizer" onClick={() => setMobileOpen(false)} className="block py-1">
                  {dict.nav.organizer}
                </Link>
                <Link href="/jury" onClick={() => setMobileOpen(false)} className="block py-1">
                  {dict.nav.jury}
                </Link>
                {user.globalRole === GlobalRole.SUPER_ADMIN && (
                  <Link href="/admin" onClick={() => setMobileOpen(false)} className="block py-1 text-rose-700 font-semibold">
                    {dict.nav.admin}
                  </Link>
                )}
                <button type="button" onClick={handleLogout} className="mt-2 w-full rounded-md bg-slate-900 py-2 text-white">
                  {dict.nav.logout}
                </button>
              </>
            ) : (
              <div className="flex gap-2 pt-2">
                <Link href="/login" onClick={() => setMobileOpen(false)} className="flex-1 text-center rounded-md border py-2">
                  {dict.nav.login}
                </Link>
                <Link href="/register" onClick={() => setMobileOpen(false)} className="flex-1 text-center rounded-md bg-emerald-700 py-2 text-white">
                  {dict.nav.register}
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 space-y-2">
        {!isOnline && <FeedbackBanner kind="warning" message={dict.common.offlineBanner} />}
        {platformStatus?.maintenanceMode && (
          <FeedbackBanner
            kind="warning"
            message={
              (locale === 'en' ? platformStatus.maintenanceMessageEn : platformStatus.maintenanceMessageFr) ||
              dict.common.maintenanceBanner
            }
          />
        )}
      </div>

      <main id="main-content" className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-xs text-slate-600">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <span className="font-semibold text-slate-800">{dict.brand.name}</span> — {dict.brand.country} ({dict.brand.timezoneLabel})
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/legal" className="hover:text-emerald-700 hover:underline">
              {dict.legal.legalNoticeLink}
            </Link>
            <Link href="/privacy" className="hover:text-emerald-700 hover:underline">
              {dict.legal.privacyLink}
            </Link>
            <Link href="/terms" className="hover:text-emerald-700 hover:underline">
              {dict.legal.termsLink}
            </Link>
            {user && (
              <button
                type="button"
                onClick={() => setFeedbackOpen((prev) => !prev)}
                className="underline hover:text-emerald-700"
              >
                Feedback plateforme
              </button>
            )}
          </div>
        </div>
        {feedbackOpen && user && (
          <form onSubmit={handleSendFeedback} className="mx-auto mt-4 max-w-xl rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800">Retour utilisateur (TRA-09)</span>
              <button type="button" onClick={() => setFeedbackOpen(false)} className="text-slate-500">✕</button>
            </div>
            <select
              value={feedbackCategory}
              onChange={(e) => setFeedbackCategory(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="UX">Ergonomie / Interface</option>
              <option value="BUG">Anomalie technique</option>
              <option value="SUGGESTION">Suggestion</option>
            </select>
            <textarea
              required
              rows={2}
              value={feedbackMsg}
              onChange={(e) => setFeedbackMsg(e.target.value)}
              placeholder="Décrivez votre retour..."
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            {feedbackSent && <FeedbackBanner kind="success" message={dict.common.savedSuccess} />}
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white">
              {dict.common.submit}
            </button>
          </form>
        )}
      </footer>
    </div>
  );
}
