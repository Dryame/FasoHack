'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { GlobalRole } from '@fasohack/shared';
import {
  Bell,
  Briefcase,
  Globe,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Scale,
  Shield,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { sdk } from '../../lib/sdk';
import { FeedbackBanner } from '../ui/primitives';

const AUTH_ROUTES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/2fa',
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { locale, dict, setLocale, user, logout, platformStatus, isOnline } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAuthRoute = AUTH_ROUTES.some((route) => pathname === route || pathname?.startsWith(`${route}/`));
  const isFullBleed =
    isAuthRoute ||
    pathname === '/' ||
    pathname === '/hackathons' ||
    pathname === '/teams';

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

  const navLinkClass = (href: string) => {
    const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
    return `inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] xl:text-sm font-medium transition whitespace-nowrap ${
      active
        ? 'bg-[#E7F5EC] text-[#045D2F] font-bold shadow-[inset_0_-2px_0_#045D2F]'
        : 'text-slate-700 hover:bg-slate-100 hover:text-[#045D2F]'
    }`;
  };

  if (isAuthRoute) {
    return (
      <div className="min-h-screen flex flex-col bg-white text-[#0B1B2B]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#045D2F] focus:px-4 focus:py-2 focus:text-white"
        >
          {dict.nav.skipToContent}
        </a>
        <div className="fixed top-4 right-4 sm:right-6 z-50">
          <button
            type="button"
            onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')}
            aria-label="Changer de langue"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur hover:border-[#045D2F]/40 hover:bg-[#F4FAF6]"
          >
            <Globe className="h-3.5 w-3.5 text-[#045D2F]" />
            <span>{locale === 'en' ? 'English' : 'Français'}</span>
          </button>
        </div>
        <main id="main-content" className="min-h-screen w-full flex flex-col">
          {children}
        </main>
      </div>
    );
  }

  const displayName =
    user?.firstName ||
    (user as unknown as { profile?: { firstName?: string } } | null)?.profile?.firstName ||
    dict.nav.profile;
  const userInitial = (displayName.charAt(0) || 'F').toUpperCase();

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
          <div className="flex items-center gap-4 shrink-0">
            <Link href="/" className="flex items-center shrink-0">
              <img
                src="/images/logo.png"
                alt={dict.brand.name}
                className="h-10 sm:h-11 w-auto object-contain"
              />
            </Link>
            <span className="hidden lg:block h-7 w-px bg-slate-200" aria-hidden="true" />
          </div>

          <nav aria-label="Navigation principale" className="hidden lg:flex flex-1 items-center justify-center gap-1 xl:gap-1.5 min-w-0 overflow-x-auto">
            <Link href="/" className={navLinkClass('/')}>
              <Home className="h-3.5 w-3.5 shrink-0" />
              <span>{locale === 'en' ? 'Home' : 'Accueil'}</span>
            </Link>
            <Link href="/hackathons" className={navLinkClass('/hackathons')}>
              <Trophy className="h-3.5 w-3.5 shrink-0" />
              <span>{dict.nav.hackathons}</span>
            </Link>
            {user && (
              <>
                <Link href="/dashboard" className={navLinkClass('/dashboard')}>
                  <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                  <span>{dict.nav.dashboard}</span>
                </Link>
                <Link href="/teams" className={navLinkClass('/teams')}>
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span>{dict.nav.teams}</span>
                </Link>
                <Link href="/profile" className={navLinkClass('/profile')}>
                  <Bell className="h-3.5 w-3.5 shrink-0" />
                  <span>{dict.nav.profile}</span>
                </Link>
                <Link href="/jury" className={navLinkClass('/jury')}>
                  <Scale className="h-3.5 w-3.5 shrink-0" />
                  <span>{dict.nav.jury}</span>
                </Link>
                {(user.globalRole === GlobalRole.CLIENT_ADMIN || user.globalRole === GlobalRole.SUPER_ADMIN) && (
                  <Link href="/organizer" className={navLinkClass('/organizer')}>
                    <Briefcase className="h-3.5 w-3.5 shrink-0" />
                    <span>{dict.nav.organizer}</span>
                  </Link>
                )}
                {user.globalRole === GlobalRole.SUPER_ADMIN && (
                  <Link
                    href="/admin"
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] xl:text-sm font-semibold transition whitespace-nowrap ${
                      pathname?.startsWith('/admin')
                        ? 'bg-rose-50 text-rose-800 shadow-[inset_0_-2px_0_#BE123C]'
                        : 'text-rose-700 hover:bg-rose-50'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5 shrink-0" />
                    <span>{dict.nav.admin}</span>
                  </Link>
                )}
              </>
            )}
          </nav>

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
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  href="/profile"
                  className="hidden xl:inline-flex items-center gap-2 rounded-full border border-[#BDE3CB] bg-[#F4FAF6] px-3 py-1.5 text-xs font-bold text-[#045D2F] hover:bg-[#E7F5EC]"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#045D2F] text-[10px] font-black text-white">
                    {userInitial}
                  </span>
                  <span className="max-w-[120px] truncate">{displayName}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0B1B2B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172D44] transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{dict.nav.logout}</span>
                </button>
              </div>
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
            <Link href="/" onClick={() => setMobileOpen(false)} className="block rounded-lg px-3 py-2 font-medium hover:bg-[#F4FAF6]">
              {locale === 'en' ? 'Home' : 'Accueil'}
            </Link>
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
            : 'flex-1 w-full px-4 py-6 sm:px-8 lg:px-12'
        }
      >
        {children}
      </main>

      <footer className="w-full border-t-2 border-[#F5B700]/75 bg-[#023B1E] text-emerald-100/90 text-xs">
        <div className="w-full px-4 py-9 sm:px-8 lg:px-12 grid gap-8 md:grid-cols-12 items-start">
          <div className="md:col-span-5 space-y-3">
            <Link href="/" className="inline-flex items-center rounded-xl bg-white px-3 py-1.5 shadow-sm">
              <img src="/images/logo.png" alt={dict.brand.name} className="h-7 w-auto object-contain" />
            </Link>
            <p className="text-sm font-semibold text-white leading-relaxed max-w-md">
              {locale === 'en'
                ? 'Building digital sovereignty together in Burkina Faso.'
                : 'Ensemble, construisons la souveraineté numérique du Burkina Faso.'}
            </p>
            <p className="text-[11px] text-emerald-200/80">
              {dict.brand.country} • {dict.brand.timezoneLabel}
            </p>
          </div>

          <div className="md:col-span-4 grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <p className="font-bold uppercase tracking-wider text-[11px] text-[#F5B700]">
                {locale === 'en' ? 'Platform' : 'Plateforme'}
              </p>
              <ul className="space-y-1.5">
                <li><Link href="/" className="hover:text-white hover:underline">{locale === 'en' ? 'Home' : 'Accueil'}</Link></li>
                <li><Link href="/hackathons" className="hover:text-white hover:underline">{dict.nav.hackathons}</Link></li>
                <li>
                  <Link href={user ? '/dashboard' : '/login'} className="hover:text-white hover:underline">
                    {user ? dict.nav.dashboard : dict.nav.login}
                  </Link>
                </li>
                {user && (
                  <li><Link href="/teams" className="hover:text-white hover:underline">{dict.nav.teams}</Link></li>
                )}
              </ul>
            </div>

            <div className="space-y-2">
              <p className="font-bold uppercase tracking-wider text-[11px] text-[#F5B700]">
                {locale === 'en' ? 'Compliance' : 'Conformité'}
              </p>
              <ul className="space-y-1.5">
                <li><Link href="/legal" className="hover:text-white hover:underline">{dict.legal.legalNoticeLink}</Link></li>
                <li><Link href="/privacy" className="hover:text-white hover:underline">{dict.legal.privacyLink}</Link></li>
                <li><Link href="/terms" className="hover:text-white hover:underline">{dict.legal.termsLink}</Link></li>
              </ul>
            </div>
          </div>

          <div className="md:col-span-3 flex flex-col md:items-end justify-between gap-2">
            <p className="font-bold uppercase tracking-wider text-[11px] text-[#F5B700]">
              {locale === 'en' ? 'Official Jurisdiction' : 'Ancrage Institutionnel'}
            </p>
            <p className="text-[11px] text-emerald-100/85 md:text-right">
              Loi N° 001-2021/AN • CIL Ouagadougou
            </p>
            <p className="text-[11px] text-emerald-200/75 md:text-right pt-2">
              © {new Date().getFullYear()} {dict.brand.name}. {locale === 'en' ? 'All rights reserved.' : 'Tous droits réservés.'}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

