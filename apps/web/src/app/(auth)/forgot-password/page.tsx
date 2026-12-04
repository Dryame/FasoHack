'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Mail } from 'lucide-react';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { AuthSplitLayout } from '../../../components/auth/auth-split-layout';
import { FeedbackBanner } from '../../../components/ui/primitives';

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
    <AuthSplitLayout>
      <div className="space-y-6">
        <div className="text-center space-y-2">
          <img src="/images/logo.png" alt="FasoHack" className="h-10 w-auto mx-auto object-contain" />
          <h2 className="text-2xl font-extrabold text-[#0B1B2B]">{dict.auth.forgotPassword}</h2>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}
          <div className="relative">
            <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#045D2F]" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={dict.auth.email}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2.5 focus:bg-white"
            />
          </div>
          <button type="submit" className="w-full rounded-full bg-[#045D2F] py-3 font-bold text-white hover:bg-[#034724] transition">
            {dict.common.submit}
          </button>
          <p className="text-center text-xs text-slate-600">
            <Link href="/login" className="font-bold text-[#045D2F] hover:underline">
              {dict.nav.login}
            </Link>
          </p>
        </form>
      </div>
    </AuthSplitLayout>
  );
}

