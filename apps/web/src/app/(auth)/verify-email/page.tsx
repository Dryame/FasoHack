'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Mail } from 'lucide-react';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { AuthSplitLayout } from '../../../components/auth/auth-split-layout';
import { FeedbackBanner } from '../../../components/ui/primitives';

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
    <AuthSplitLayout>
      <div className="space-y-6">
        <div className="text-center space-y-2">
          <img src="/images/logo.png" alt="FasoHack" className="h-10 w-auto mx-auto object-contain" />
          <h2 className="text-2xl font-extrabold text-[#0B1B2B]">{dict.auth.verifyEmailTitle}</h2>
        </div>
        <div className="space-y-4 text-sm">
          {status && <FeedbackBanner kind={status.kind} message={status.text} />}
          {status?.kind === 'success' && (
            <Link href="/login" className="block text-center rounded-full bg-[#045D2F] py-3 font-bold text-white hover:bg-[#034724] transition">
              {dict.nav.login}
            </Link>
          )}
          {mode !== 'email-change' && (
            <form onSubmit={handleResend} className="space-y-3 border-t border-slate-100 pt-4">
              <label className="block text-xs font-semibold text-slate-600">Renvoyer un lien de vérification</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#045D2F]" />
                <input
                  type="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder={dict.auth.email}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2.5 focus:bg-white"
                />
              </div>
              <button type="submit" className="w-full rounded-full border border-[#045D2F]/30 bg-[#F4FAF6] py-2.5 font-semibold text-[#045D2F] hover:bg-[#E7F5EC]">
                Renvoyer
              </button>
            </form>
          )}
        </div>
      </div>
    </AuthSplitLayout>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement...</div>}>
      <VerifyEmailInner />
    </Suspense>
  );
}

