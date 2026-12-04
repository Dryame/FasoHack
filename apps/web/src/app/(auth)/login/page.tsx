'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Code2, Eye, EyeOff, Lock, LogIn, Mail, Rocket, Trophy, Users } from 'lucide-react';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { FeedbackBanner } from '../../../components/ui/primitives';

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, dict, refreshUser } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirect = searchParams.get('redirect') || '/dashboard';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const outcome = await sdk.auth.login({ email, password });
      if (outcome.requiresTwoFactorSetup) {
        router.push(`/2fa?mode=setup&redirect=${encodeURIComponent(redirect)}`);
        return;
      }
      if (outcome.requiresTwoFactor) {
        router.push(`/2fa?mode=verify&redirect=${encodeURIComponent(redirect)}`);
        return;
      }
      await refreshUser();
      router.push(redirect);
    } catch (err) {
      setError(getErrorMessage(err, dict.common.errorGeneric));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl py-2 sm:py-6">
      <div className="overflow-hidden rounded-3xl border border-emerald-950/10 bg-white shadow-[0_18px_50px_rgba(4,93,47,0.10)] grid lg:grid-cols-[1.1fr_0.9fr]">
        {/* Panneau gauche vert profond fidèle à pageconnexion.png */}
        <aside className="relative flex flex-col justify-between bg-gradient-to-br from-[#024B27] via-[#045D2F] to-[#02331A] p-8 sm:p-10 text-white overflow-hidden">
          <div className="fh-dot-grid absolute inset-0 opacity-35 pointer-events-none" />

          <div className="relative z-10 space-y-6">
            <div className="inline-flex rounded-xl bg-white px-3.5 py-2 shadow-sm">
              <img src="/images/logo.png" alt="FasoHack" className="h-8 w-auto object-contain" />
            </div>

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
              <p className="text-sm text-emerald-100/90 max-w-md">
                {dict.publicZone.heroSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 text-center text-xs">
              <div className="space-y-2">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 border border-white/15">
                  <Rocket className="h-5 w-5 text-white" />
                </div>
                <p className="font-semibold leading-tight">Découvrir les hackathons</p>
              </div>
              <div className="space-y-2 border-x border-white/15 px-2">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 border border-white/15">
                  <Users className="h-5 w-5 text-white" />
                </div>
                <p className="font-semibold leading-tight">Développer vos talents</p>
              </div>
              <div className="space-y-2">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 border border-white/15">
                  <Trophy className="h-5 w-5 text-white" />
                </div>
                <p className="font-semibold leading-tight">Construire le numérique</p>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-10 pt-4">
            <p className="inline-block border-l-2 border-[#F5B700] pl-3 text-xs italic text-emerald-100">
              Innover aujourd&apos;hui, bâtir demain.
            </p>
          </div>

          <svg
            aria-hidden="true"
            viewBox="0 0 400 70"
            className="pointer-events-none absolute bottom-0 left-0 w-full h-14"
            preserveAspectRatio="none"
          >
            <path d="M0 10 Q 150 75 400 55 L400 70 L0 70 Z" fill="#F5B700" />
            <path d="M0 24 Q 165 80 400 62 L400 70 L0 70 Z" fill="#FFFFFF" />
          </svg>
        </aside>

        {/* Panneau droit formulaire Connexion */}
        <div className="p-7 sm:p-10 flex flex-col justify-center bg-white">
          <div className="text-center space-y-2 mb-6">
            <img src="/images/logo.png" alt="FasoHack" className="h-10 w-auto mx-auto object-contain" />
            <h2 className="text-2xl font-extrabold text-[#0B1B2B]">{dict.auth.loginTitle}</h2>
            <p className="text-xs text-slate-600">
              Accédez à votre espace pour continuer votre aventure{' '}
              <span className="font-bold text-[#045D2F]">FasoHack</span>.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <FeedbackBanner kind="error" message={error} />}

            <div className="relative">
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#045D2F]" aria-hidden="true" />
              <input
                type="email"
                required
                aria-label={dict.auth.email}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={dict.auth.email}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-2.5 text-sm focus:bg-white"
              />
            </div>

            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#045D2F]" aria-hidden="true" />
              <input
                type={showPwd ? 'text' : 'password'}
                required
                aria-label={dict.auth.password}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={dict.auth.password}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-10 py-2.5 text-sm focus:bg-white"
              />
              <button
                type="button"
                aria-label={showPwd ? 'Masquer' : 'Afficher'}
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-[#045D2F]"
              >
                {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <div className="flex items-center justify-end text-xs">
              <Link href="/forgot-password" className="font-semibold text-[#045D2F] hover:underline">
                {dict.auth.forgotPassword}
              </Link>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#045D2F] py-2.5 text-sm font-bold text-white shadow hover:bg-[#034724] disabled:opacity-50 transition"
            >
              <LogIn className="h-4 w-4" />
              <span>{submitting ? dict.common.loading : dict.nav.login}</span>
            </button>

            <p className="pt-2 text-center text-xs text-slate-600">
              Vous n&apos;avez pas de compte ?{' '}
              <Link
                href={`/register?redirect=${encodeURIComponent(redirect)}`}
                className="inline-flex items-center gap-1 font-bold text-[#045D2F] hover:underline"
              >
                <span>Créer un compte</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement...</div>}>
      <LoginInner />
    </Suspense>
  );
}
