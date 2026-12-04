'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Info } from 'lucide-react';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const styles: Record<BadgeTone, string> = {
    success: 'bg-[#E7F5EC] text-[#045D2F] border-[#BDE3CB]',
    warning: 'bg-[#FEF3D9] text-[#926000] border-[#F7DA8A]',
    danger: 'bg-rose-50 text-rose-800 border-rose-200',
    info: 'bg-sky-50 text-sky-800 border-sky-200',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-tight ${styles[tone]}`}>
      {label}
    </span>
  );
}

export function FeedbackBanner({
  kind,
  message,
}: {
  kind: 'success' | 'error' | 'warning' | 'info';
  message: string;
}) {
  const styles =
    kind === 'success'
      ? 'border-[#B6E2C7] bg-[#EAF7EF] text-[#045D2F]'
      : kind === 'warning'
        ? 'border-[#F7DA8A] bg-[#FEF8E7] text-[#8A5A00]'
        : kind === 'info'
          ? 'border-sky-200 bg-sky-50 text-sky-900'
          : 'border-rose-200 bg-rose-50 text-rose-900';

  return (
    <div role="alert" className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm shadow-sm ${styles}`}>
      {kind === 'success' ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      ) : kind === 'info' ? (
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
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
          {title && <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0B1B2B]">{title}</h2>}
          {subtitle && <p className="mt-0.5 text-xs sm:text-sm text-slate-600">{subtitle}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

export function WorkspaceBanner({
  eyebrow,
  title,
  subtitle,
  icon,
  rightSlot,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}) {
  return (
    <section className="w-full rounded-2xl bg-gradient-to-r from-[#023B1E] via-[#045D2F] to-[#06743B] px-6 py-6 sm:px-8 text-white border-b-4 border-[#F5B700] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          {eyebrow && (
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#F5B700]">
              {eyebrow}
            </p>
          )}
          <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2.5">
            {icon && <span className="text-[#F5B700] shrink-0">{icon}</span>}
            <span>{title}</span>
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-3xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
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
      <span className="font-mono font-bold tabular-nums">
        {days > 0 ? `${days}j ` : ''}
        {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:{String(secs).padStart(2, '0')}
      </span>
    </div>
  );
}
