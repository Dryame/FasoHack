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
    neutral: 'bg-slate-100 text-slate-700 border-slate-200/80',
    success: 'bg-[#E3F5EA] text-[#045D2F] border-[#BDE4CC]',
    warning: 'bg-[#FEF6D8] text-[#855A00] border-[#F6DF8D]',
    danger: 'bg-rose-50 text-rose-800 border-rose-200',
    info: 'bg-[#E6F1FE] text-[#0E56A8] border-[#C2DCFA]',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${styles[tone]}`}>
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
        ? 'border-[#F5D67B] bg-[#FEF9E6] text-[#7A5200]'
        : 'border-[#B6E2C7] bg-[#EAF7EF] text-[#045D2F]';

  return (
    <div role="alert" className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm shadow-sm ${styles}`}>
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
    <section
      className={`rounded-2xl border border-emerald-950/10 bg-white p-5 sm:p-6 shadow-[0_8px_28px_rgba(4,93,47,0.05)] ${className}`}
    >
      {(title || subtitle) && (
        <header className="mb-4 border-b border-slate-100 pb-3">
          {title && <h2 className="text-lg font-bold text-[#0B1B2B]">{title}</h2>}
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
    <div className="inline-flex items-center gap-2 rounded-full border border-[#B6E2C7] bg-[#EAF7EF] px-4 py-1.5 text-sm font-medium text-[#045D2F]">
      <Clock className="h-4 w-4 text-[#045D2F]" />
      <span>{label} :</span>
      <span className="font-mono font-bold">
        {days > 0 ? `${days}j ` : ''}
        {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:{String(secs).padStart(2, '0')}
      </span>
    </div>
  );
}
