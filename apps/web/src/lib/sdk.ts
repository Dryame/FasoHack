import { AppLocale } from '@fasohack/i18n';
import { createFasoHackClient, FasoHackApiError } from '@fasohack/sdk';
import { HackathonPublicSummary } from '@fasohack/shared';

export { FasoHackApiError };

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export const WS_BASE_URL =
  process.env.NEXT_PUBLIC_WS_URL || API_BASE_URL.replace(/\/api\/v1\/?$/, '');

const LOCALE_KEY = 'fasohack_locale';

export function getStoredLocale(): AppLocale {
  if (typeof window === 'undefined') return 'fr';
  const raw = window.localStorage.getItem(LOCALE_KEY);
  return raw === 'en' ? 'en' : 'fr';
}

export function setStoredLocale(locale: AppLocale): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LOCALE_KEY, locale);
  document.documentElement.lang = locale;
}

export const sdk = createFasoHackClient({
  baseUrl: API_BASE_URL,
  getLocale: getStoredLocale,
});

export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof FasoHackApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function toIcsTimestamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

// PUB-07 : Export iCalendar (.ics) des jalons du hackathon
export function buildHackathonIcs(hackathon: HackathonPublicSummary): string {
  const title =
    hackathon.resolvedTranslation?.title ??
    hackathon.title ??
    hackathon.translations?.[0]?.title ??
    hackathon.slug;
  const start = hackathon.startsAt ?? hackathon.registrationOpensAt ?? new Date().toISOString();
  const end = hackathon.endsAt ?? hackathon.submissionDeadline ?? start;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FasoHack//Hackathons Burkina Faso//FR',
    'BEGIN:VEVENT',
    `UID:${hackathon.id}@fasohack.bf`,
    `DTSTAMP:${toIcsTimestamp(new Date().toISOString())}`,
    `DTSTART:${toIcsTimestamp(start)}`,
    `DTEND:${toIcsTimestamp(end)}`,
    `SUMMARY:${title.replace(/\r?\n/g, ' ')}`,
    `LOCATION:${(hackathon.location ?? hackathon.locationMode).replace(/\r?\n/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n');
}

export function downloadBlobFile(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
