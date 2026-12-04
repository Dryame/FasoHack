'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Eye, EyeOff, Lock, LogIn, Mail } from 'lucide-react';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { AuthSplitLayout } from '../../../components/auth/auth-split-layout';
import { FeedbackBanner } from '../../../components/ui/primitives';

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { dict, refreshUser } = useApp();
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
    <AuthSplitLayout>
      <div className="space-y-6">
        <div className="text-center space-y-2">
          <img src="/images/logo.png" alt="FasoHack" className="h-11 w-auto mx-auto object-contain" />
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
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2.5 text-sm focus:bg-white"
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
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-10 py-2.5 text-sm focus:bg-white"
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
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#045D2F] py-3 text-sm font-bold text-white hover:bg-[#034724] disabled:opacity-50 transition"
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
    </AuthSplitLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement...</div>}>
      <LoginInner />
    </Suspense>
  );
}

