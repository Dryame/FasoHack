'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { GlobalRole } from '@fasohack/shared';
import { Globe, LogIn, LogOut, Menu, X } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { sdk } from '../../lib/sdk';
import { FeedbackBanner } from '../ui/primitives';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { locale, dict, setLocale, user, logout, platformStatus, isOnline } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState('UX');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const isFullBleed =
    pathname === '/' ||
    pathname === '/hackathons' ||
    pathname === '/teams' ||
    pathname === '/login' ||
    pathname === '/register';

  useEffect(() => {
    if (typeof window === 'undefined' || !pathname) return;
    const navEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const loadMs =
      navEntry && navEntry.domContentLoadedEventEnd > 0
        ? Math.round(navEntry.domContentLoadedEventEnd)
        : Math.round(performance.now());
    const deviceType = window.innerWidth < 768 ? 'MOBILE' : 'DESKTOP';
    void sdk.admin.recordUxTelemetry(pathname, Math.min(loadMs, 60000), deviceType).catch(() => undefined);
  }, [pathname]);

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

  const navLinkClass = (href: string) => {
    const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
    return `rounded-xl px-3 py-2 text-sm font-medium transition whitespace-nowrap ${
      active
        ? 'bg-[#E7F5EC] text-[#045D2F] font-semibold'
        : 'text-slate-700 hover:bg-slate-100 hover:text-[#045D2F]'
    }`;
  };

  return (
    <div className="min-h-screen flex flex-col text-[#0B1B2B]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#045D2F] focus:px-4 focus:py-2 focus:text-white"
      >
        {dict.nav.skipToContent}
      </a>

      <header className="sticky top-0 z-40 w-full border-b border-emerald-950/10 bg-white/95 backdrop-blur">
        <div className="w-full flex items-center justify-between gap-4 px-4 py-2.5 sm:px-8 lg:px-10">
          <div className="flex items-center gap-6 min-w-0">
            <Link href="/" className="flex items-center shrink-0">
              <img
                src="/images/logo.png"
                alt={dict.brand.name}
                className="h-10 sm:h-11 w-auto object-contain"
              />
            </Link>
            <nav aria-label="Navigation principale" className="hidden lg:flex items-center gap-1.5">
              <Link href="/hackathons" className={navLinkClass('/hackathons')}>
                {dict.nav.hackathons}
              </Link>
              {user && (
                <>
                  <Link href="/dashboard" className={navLinkClass('/dashboard')}>
                    {dict.nav.dashboard}
                  </Link>
                  <Link href="/teams" className={navLinkClass('/teams')}>
                    {dict.nav.teams}
                  </Link>
                  <Link href="/profile" className={navLinkClass('/profile')}>
                    {dict.nav.profile}
                  </Link>
                  <Link href="/jury" className={navLinkClass('/jury')}>
                    {dict.nav.jury}
                  </Link>
                  {(user.globalRole === GlobalRole.CLIENT_ADMIN || user.globalRole === GlobalRole.SUPER_ADMIN) && (
                    <Link href="/organizer" className={navLinkClass('/organizer')}>
                      {dict.nav.organizer}
                    </Link>
                  )}
                  {user.globalRole === GlobalRole.SUPER_ADMIN && (
                    <Link
                      href="/admin"
                      className={`rounded-xl px-3 py-2 text-sm font-semibold transition whitespace-nowrap ${
                        pathname?.startsWith('/admin')
                          ? 'bg-rose-50 text-rose-800'
                          : 'text-rose-700 hover:bg-rose-50'
                      }`}
                    >
                      {dict.nav.admin}
                    </Link>
                  )}
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')}
              aria-label="Changer de langue"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#045D2F]/40 hover:bg-[#F4FAF6]"
            >
              <Globe className="h-3.5 w-3.5 text-[#045D2F]" />
              <span>{locale.toUpperCase()}</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#0B1B2B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172D44] transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{dict.nav.logout}</span>
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#045D2F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#034724] transition"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{dict.nav.login}</span>
                </Link>
                <Link
                  href="/register"
                  className="rounded-full border border-[#045D2F]/30 bg-[#F4FAF6] px-4 py-2 text-xs font-semibold text-[#045D2F] hover:bg-[#E7F5EC] transition"
                >
                  {dict.nav.register}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Menu"
              className="lg:hidden rounded-xl border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1.5 text-sm">
            <Link href="/hackathons" onClick={() => setMobileOpen(false)} className="block rounded-lg px-3 py-2 font-medium hover:bg-[#F4FAF6]">
              {dict.nav.hackathons}
            </Link>
            {user ? (
              <>
                <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-[#F4FAF6]">
                  {dict.nav.dashboard}
                </Link>
                <Link href="/teams" onClick={() => setMobileOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-[#F4FAF6]">
                  {dict.nav.teams}
                </Link>
                <Link href="/profile" onClick={() => setMobileOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-[#F4FAF6]">
                  {dict.nav.profile}
                </Link>
                <Link href="/jury" onClick={() => setMobileOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-[#F4FAF6]">
                  {dict.nav.jury}
                </Link>
                {(user.globalRole === GlobalRole.CLIENT_ADMIN || user.globalRole === GlobalRole.SUPER_ADMIN) && (
                  <Link href="/organizer" onClick={() => setMobileOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-[#F4FAF6]">
                    {dict.nav.organizer}
                  </Link>
                )}
                {user.globalRole === GlobalRole.SUPER_ADMIN && (
                  <Link href="/admin" onClick={() => setMobileOpen(false)} className="block rounded-lg px-3 py-2 text-rose-700 font-semibold">
                    {dict.nav.admin}
                  </Link>
                )}
                <button type="button" onClick={handleLogout} className="mt-2 w-full rounded-full bg-[#0B1B2B] py-2 font-semibold text-white">
                  {dict.nav.logout}
                </button>
              </>
            ) : (
              <div className="flex gap-2 pt-2">
                <Link href="/login" onClick={() => setMobileOpen(false)} className="flex-1 text-center rounded-full bg-[#045D2F] py-2 font-semibold text-white">
                  {dict.nav.login}
                </Link>
                <Link href="/register" onClick={() => setMobileOpen(false)} className="flex-1 text-center rounded-full border border-[#045D2F]/30 py-2 font-semibold text-[#045D2F]">
                  {dict.nav.register}
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      {(!isOnline || platformStatus?.maintenanceMode) && (
        <div className="w-full px-4 pt-3 sm:px-8 lg:px-10 space-y-2">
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
      )}

      <main
        id="main-content"
        className={
          isFullBleed
            ? 'flex-1 w-full flex flex-col'
            : 'flex-1 w-full max-w-[1600px] mx-auto px-4 py-6 sm:px-8 lg:px-10'
        }
      >
        {children}
      </main>

      <footer className="w-full bg-[#023B1E] text-emerald-100/90 py-5 text-xs">
        <div className="w-full flex flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center rounded-lg bg-white px-2.5 py-1">
              <img src="/images/logo.png" alt={dict.brand.name} className="h-6 w-auto object-contain" />
            </span>
            <span className="text-emerald-100/85">
              Ensemble, construisons la souveraineté numérique du Burkina Faso ({dict.brand.timezoneLabel}).
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-emerald-100">
            <Link href="/legal" className="hover:text-[#F5B700] hover:underline">
              {dict.legal.legalNoticeLink}
            </Link>
            <Link href="/privacy" className="hover:text-[#F5B700] hover:underline">
              {dict.legal.privacyLink}
            </Link>
            <Link href="/terms" className="hover:text-[#F5B700] hover:underline">
              {dict.legal.termsLink}
            </Link>
            {user && (
              <button
                type="button"
                onClick={() => setFeedbackOpen((prev) => !prev)}
                className="rounded-full border border-emerald-400/40 px-3.5 py-1 font-semibold text-[#F5B700] hover:bg-white/10"
              >
                Feedback plateforme
              </button>
            )}
          </div>
        </div>
        {feedbackOpen && user && (
          <form onSubmit={handleSendFeedback} className="mx-auto mt-4 max-w-xl rounded-2xl border border-emerald-200 bg-white p-4 space-y-3 text-slate-900 shadow-lg">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#045D2F]">Retour utilisateur (TRA-09)</span>
              <button type="button" onClick={() => setFeedbackOpen(false)} className="text-slate-500 hover:text-slate-800">✕</button>
            </div>
            <select
              value={feedbackCategory}
              onChange={(e) => setFeedbackCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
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
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            {feedbackSent && <FeedbackBanner kind="success" message={dict.common.savedSuccess} />}
            <button type="submit" className="rounded-full bg-[#045D2F] px-5 py-1.5 text-xs font-semibold text-white hover:bg-[#034724]">
              {dict.common.submit}
            </button>
          </form>
        )}
      </footer>
    </div>
  );
}
