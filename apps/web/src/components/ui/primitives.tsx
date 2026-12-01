'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-slate-100 text-slate-800 border-slate-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    warning: 'bg-amber-50 text-amber-900 border-amber-200',
    danger: 'bg-rose-50 text-rose-800 border-rose-200',
    info: 'bg-sky-50 text-sky-800 border-sky-200',
  };
  return (
    <span className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${styles[tone]}`}>
      {label}
    </span>
  );
}

export function FeedbackBanner({
  kind,
  message,
}: {
  kind: 'error' | 'success' | 'warning';
  message: string;
}) {
  const styles =
    kind === 'error'
      ? 'border-rose-300 bg-rose-50 text-rose-900'
      : kind === 'warning'
        ? 'border-amber-300 bg-amber-50 text-amber-900'
        : 'border-emerald-300 bg-emerald-50 text-emerald-900';

  return (
    <div role="alert" className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${styles}`}>
      {kind === 'success' ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
}

export function Card({
  title,
  subtitle,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
      {(title || subtitle) && (
        <header className="mb-4 border-b border-slate-100 pb-3">
          {title && <h2 className="text-lg font-semibold text-slate-900">{title}</h2>}
          {subtitle && <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

export function ServerCountdown({
  serverTimeUtc,
  targetAt,
  label,
}: {
  serverTimeUtc: string;
  targetAt: string | null;
  label: string;
}) {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  useEffect(() => {
    if (!targetAt) return;
    const skewMs = new Date(serverTimeUtc).getTime() - Date.now();
    const update = () => {
      const syncedNow = Date.now() + skewMs;
      const diff = Math.max(0, Math.floor((new Date(targetAt).getTime() - syncedNow) / 1000));
      setRemainingSeconds(diff);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [serverTimeUtc, targetAt]);

  if (!targetAt) return null;

  const days = Math.floor(remainingSeconds / 86400);
  const hours = Math.floor((remainingSeconds % 86400) / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const secs = remainingSeconds % 60;

  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-900">
      <Clock className="h-4 w-4 text-emerald-700" />
      <span>{label} :</span>
      <span className="font-mono font-bold">
        {days > 0 ? `${days}j ` : ''}
        {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:{String(secs).padStart(2, '0')}
      </span>
    </div>
  );
}
