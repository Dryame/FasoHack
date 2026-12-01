'use client';

import React, { useState } from 'react';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { Card, FeedbackBanner } from '../../../components/ui/primitives';

export default function ForgotPasswordPage() {
  const { dict } = useApp();
  const [email, setEmail] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await sdk.auth.forgotPassword(email);
      setFeedback({ kind: 'success', text: res.message });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <Card title={dict.auth.forgotPassword}>
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={dict.auth.email} className="w-full rounded-md border border-slate-300 px-3 py-2" />
          <button type="submit" className="w-full rounded-md bg-emerald-700 py-2 font-semibold text-white">
            {dict.common.submit}
          </button>
        </form>
      </Card>
    </div>
  );
}
