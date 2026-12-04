'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { Card, FeedbackBanner } from '../../../components/ui/primitives';

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const mode = searchParams.get('mode') || 'register';
  const { dict } = useApp();
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [resendEmail, setResendEmail] = useState('');

  useEffect(() => {
    if (!token) return;
    const req =
      mode === 'email-change'
        ? sdk.auth.verifyEmailChange(token)
        : sdk.auth.verifyEmail(token);
    void req
      .then((res) => setStatus({ kind: 'success', text: res.message }))
      .catch((err) => setStatus({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) }));
  }, [token, mode, dict.common.errorGeneric]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await sdk.auth.resendVerification(resendEmail);
      setStatus({ kind: 'success', text: res.message });
    } catch (err) {
      setStatus({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <Card title={dict.auth.verifyEmailTitle}>
        <div className="space-y-4 text-sm">
          {status && <FeedbackBanner kind={status.kind} message={status.text} />}
          {status?.kind === 'success' && (
            <Link href="/login" className="block text-center rounded-md bg-emerald-700 py-2 font-semibold text-white">
              {dict.nav.login}
            </Link>
          )}
          {mode !== 'email-change' && (
            <form onSubmit={handleResend} className="space-y-2 border-t pt-4">
              <label className="block text-xs font-semibold text-slate-600">Renvoyer un lien de vérification</label>
              <input type="email" required value={resendEmail} onChange={(e) => setResendEmail(e.target.value)} placeholder={dict.auth.email} className="w-full rounded-md border border-slate-300 px-3 py-2" />
              <button type="submit" className="w-full rounded-md border border-slate-300 py-1.5 font-semibold hover:bg-slate-100">
                Renvoyer
              </button>
            </form>
          )}
        </div>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement...</div>}>
      <VerifyEmailInner />
    </Suspense>
  );
}
