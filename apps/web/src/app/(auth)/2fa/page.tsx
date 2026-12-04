'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { TwoFactorSecretResponse } from '@fasohack/shared';
import { KeyRound } from 'lucide-react';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { AuthSplitLayout } from '../../../components/auth/auth-split-layout';
import { FeedbackBanner } from '../../../components/ui/primitives';

function TwoFactorInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get('mode') === 'setup' ? 'setup' : 'verify';
  const redirect = searchParams.get('redirect') || '/dashboard';
  const { dict, refreshUser } = useApp();

  const [setupData, setSetupData] = useState<TwoFactorSecretResponse | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (mode !== 'setup') return;
    void sdk.auth
      .generate2fa()
      .then(setSetupData)
      .catch((err) => setError(getErrorMessage(err, dict.common.errorGeneric)));
  }, [mode, dict.common.errorGeneric]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'setup') {
        await sdk.auth.enable2fa(code.trim());
      } else {
        await sdk.auth.verify2fa(code.trim());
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
          <img src="/images/logo.png" alt="FasoHack" className="h-10 w-auto mx-auto object-contain" />
          <h2 className="text-2xl font-extrabold text-[#0B1B2B]">
            {mode === 'setup' ? dict.auth.twoFactorSetupTitle : dict.auth.twoFactorTitle}
          </h2>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {error && <FeedbackBanner kind="error" message={error} />}
          {mode === 'setup' && setupData && (
            <div className="rounded-2xl border border-[#F7DA8A] bg-[#FEF8E7] p-4 space-y-2 text-xs text-amber-950">
              <p className="font-semibold flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-[#926000]" />
                Ajoutez cette clé TOTP dans votre application d’authentification :
              </p>
              <code className="block break-all rounded-lg bg-white p-2.5 font-mono text-xs border border-amber-200">{setupData.secret}</code>
              <img src={setupData.qrCodeUrl} alt="QR Code 2FA" className="mx-auto h-40 w-40 rounded-xl border bg-white p-1.5" />
            </div>
          )}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">{dict.auth.twoFactorCodeLabel}</label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="000000"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 font-mono text-center text-lg tracking-widest focus:bg-white"
            />
          </div>
          <button type="submit" disabled={submitting} className="w-full rounded-full bg-[#045D2F] py-3 font-bold text-white hover:bg-[#034724] disabled:opacity-50 transition">
            {submitting ? dict.common.loading : dict.auth.verifyCodeBtn}
          </button>
        </form>
      </div>
    </AuthSplitLayout>
  );
}

export default function TwoFactorPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement...</div>}>
      <TwoFactorInner />
    </Suspense>
  );
}

