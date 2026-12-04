'use client';

import React, { useState } from 'react';
import { MessageSquarePlus, Send } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { FeedbackBanner } from '../ui/primitives';

export function PlatformFeedbackCard({ compact = false }: { compact?: boolean }) {
  const { locale, dict, user } = useApp();
  const [category, setCategory] = useState('UX');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  if (!user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSubmitting(true);
    setStatus(null);
    try {
      await sdk.admin.submitFeedback(category, message.trim());
      setMessage('');
      setStatus({
        kind: 'success',
        text: locale === 'en' ? 'Thank you! Your feedback has been recorded.' : 'Merci ! Votre retour a bien été transmis.',
      });
    } catch (err) {
      setStatus({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-emerald-950/10 bg-white p-5 sm:p-6 shadow-[0_8px_28px_rgba(4,93,47,0.06)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F5EC] text-[#045D2F]">
            <MessageSquarePlus className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-[#0B1B2B]">
              {locale === 'en' ? 'Platform Feedback' : 'Votre avis sur la plateforme'}
            </h2>
            <p className="text-xs text-slate-600">
              {locale === 'en'
                ? 'Share a UX suggestion or report an issue (TRA-09).'
                : 'Aidez-nous à améliorer FasoHack (suggestions & anomalies — TRA-09).'}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 text-sm">
        {status && <FeedbackBanner kind={status.kind} message={status.text} />}
        <div className={compact ? 'space-y-3' : 'grid gap-3 sm:grid-cols-[200px_1fr]'}>
          <select
            aria-label="Catégorie du retour"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-[#FAFCFB] px-3 py-2 text-xs font-semibold text-[#0B1B2B]"
          >
            <option value="UX">Ergonomie / Interface</option>
            <option value="BUG">Anomalie technique</option>
            <option value="SUGGESTION">Suggestion</option>
          </select>
          <textarea
            required
            rows={compact ? 2 : 2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={locale === 'en' ? 'Describe your feedback...' : 'Décrivez votre retour ou suggestion...'}
            className="w-full rounded-xl border border-slate-200 bg-[#FAFCFB] px-3.5 py-2 text-xs focus:bg-white"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#045D2F] px-5 py-2 text-xs font-bold text-white hover:bg-[#034724] disabled:opacity-50 transition"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{submitting ? dict.common.loading : dict.common.submit}</span>
          </button>
        </div>
      </form>
    </section>
  );
}

