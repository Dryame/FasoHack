'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Rocket, Trophy, Users } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';

export function AuthSplitLayout({
  children,
  maxWidth = 'max-w-md',
}: {
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const { locale, dict } = useApp();

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-2">
      <aside className="flex flex-col justify-between bg-gradient-to-br from-[#024B27] via-[#045D2F] to-[#02331A] px-8 py-10 sm:px-12 lg:px-16 text-white">
        <div className="space-y-7 max-w-xl">
          <Link href="/" className="inline-flex rounded-xl bg-white px-3.5 py-2 shadow-sm hover:opacity-95 transition">
            <img src="/images/logo.png" alt="FasoHack" className="h-9 w-auto object-contain" />
          </Link>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-black leading-tight">
              {locale === 'en' ? (
                <>
                  Building digital sovereignty together{' '}
                  <span className="text-[#F5B700]">in Burkina Faso</span>
                </>
              ) : (
                <>
                  Construisons ensemble la souveraineté numérique{' '}
                  <span className="text-[#F5B700]">au Burkina Faso</span>
                </>
              )}
            </h1>
            <div className="h-1 w-14 rounded-full bg-[#F5B700]" />
            <p className="text-sm text-emerald-100/90 leading-relaxed">
              {dict.publicZone.heroSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-4 text-center text-xs">
            <div className="space-y-2">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
                <Rocket className="h-5 w-5 text-white" />
              </div>
              <p className="font-semibold leading-tight">
                {locale === 'en' ? 'Discover hackathons' : 'Découvrir les hackathons'}
              </p>
            </div>
            <div className="space-y-2 border-x border-white/15 px-2">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
                <Users className="h-5 w-5 text-white" />
              </div>
              <p className="font-semibold leading-tight">
                {locale === 'en' ? 'Grow your talents' : 'Développer vos talents'}
              </p>
            </div>
            <div className="space-y-2">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
                <Trophy className="h-5 w-5 text-white" />
              </div>
              <p className="font-semibold leading-tight">
                {locale === 'en' ? 'Build the future' : 'Construire le numérique'}
              </p>
            </div>
          </div>
        </div>

        <p className="mt-10 border-l-2 border-[#F5B700] pl-3 text-xs italic text-emerald-100">
          {locale === 'en' ? 'Innovate today, build tomorrow.' : "Innover aujourd'hui, bâtir demain."}
        </p>
      </aside>

      <div className="flex flex-col justify-center bg-white px-6 py-12 sm:px-12 relative">
        <div className="mx-auto w-full max-w-lg mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#045D2F] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{locale === 'en' ? 'Back to home' : "Retour à l'accueil"}</span>
          </Link>
        </div>
        <div className={`mx-auto w-full ${maxWidth}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

