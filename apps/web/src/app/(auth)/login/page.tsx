'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { Card, FeedbackBanner } from '../../../components/ui/primitives';

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { dict, refreshUser } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <div className="mx-auto max-w-md py-8">
      <Card title={dict.auth.loginTitle}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <FeedbackBanner kind="error" message={error} />}
          <div>
            <label className="block text-sm font-medium text-slate-700">{dict.auth.email}</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">{dict.auth.password}</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex items-center justify-between text-xs">
            <Link href="/forgot-password" className="text-emerald-700 hover:underline">{dict.auth.forgotPassword}</Link>
            <Link href={`/register?redirect=${encodeURIComponent(redirect)}`} className="text-slate-600 hover:underline">{dict.nav.register}</Link>
          </div>
          <button type="submit" disabled={submitting} className="w-full rounded-md bg-emerald-700 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
            {submitting ? dict.common.loading : dict.nav.login}
          </button>
        </form>
      </Card>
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
