'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { Card, FeedbackBanner } from '../../../components/ui/primitives';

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
    <div className="mx-auto max-w-md py-8">
      <Card title={dict.auth.resetPasswordTitle}>
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}
          <input type="text" required value={token} onChange={(e) => setToken(e.target.value)} placeholder="Jeton de réinitialisation" className="w-full rounded-md border border-slate-300 px-3 py-2" />
          <input type="password" required minLength={12} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Nouveau mot de passe (min. 12 caractères)" className="w-full rounded-md border border-slate-300 px-3 py-2" />
          <button type="submit" className="w-full rounded-md bg-emerald-700 py-2 font-semibold text-white">
            {dict.common.confirm}
          </button>
          {feedback?.kind === 'success' && (
            <Link href="/login" className="block text-center text-emerald-700 font-semibold">{dict.nav.login}</Link>
          )}
        </form>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement...</div>}>
      <ResetInner />
    </Suspense>
  );
}
