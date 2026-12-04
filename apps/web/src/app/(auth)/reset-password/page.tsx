'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { KeyRound, Lock } from 'lucide-react';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { AuthSplitLayout } from '../../../components/auth/auth-split-layout';
import { FeedbackBanner } from '../../../components/ui/primitives';

function ResetInner() {
  const searchParams = useSearchParams();
  const { dict } = useApp();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await sdk.auth.resetPassword(token, newPassword);
      setFeedback({ kind: 'success', text: res.message });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  return (
    <AuthSplitLayout>
      <div className="space-y-6">
        <div className="text-center space-y-2">
          <img src="/images/logo.png" alt="FasoHack" className="h-10 w-auto mx-auto object-contain" />
          <h2 className="text-2xl font-extrabold text-[#0B1B2B]">{dict.auth.resetPasswordTitle}</h2>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}
          <div className="relative">
            <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-[#045D2F]" />
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Jeton de réinitialisation"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2.5 focus:bg-white"
            />
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#045D2F]" />
            <input
              type="password"
              required
              minLength={12}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nouveau mot de passe (min. 12 caractères)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2.5 focus:bg-white"
            />
          </div>
          <button type="submit" className="w-full rounded-full bg-[#045D2F] py-3 font-bold text-white hover:bg-[#034724] transition">
            {dict.common.confirm}
          </button>
          {feedback?.kind === 'success' && (
            <Link href="/login" className="block text-center text-xs font-bold text-[#045D2F] hover:underline">
              {dict.nav.login}
            </Link>
          )}
        </form>
      </div>
    </AuthSplitLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement...</div>}>
      <ResetInner />
    </Suspense>
  );
}

