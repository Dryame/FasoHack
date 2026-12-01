import { AppLocale, enDictionary, frDictionary, TranslationDictionary } from './dictionaries';

export type { AppLocale, TranslationDictionary } from './dictionaries';
export { enDictionary, frDictionary } from './dictionaries';

export type ApiLanguageCode = 'FR' | 'EN';

export function toApiLanguage(locale: AppLocale): ApiLanguageCode {
  return locale === 'en' ? 'EN' : 'FR';
}

export function getDictionary(locale: AppLocale): TranslationDictionary {
  return locale === 'en' ? enDictionary : frDictionary;
}

// RG60 / RG85 : Résolution déterministe langue préférée -> langue principale -> autre langue
export function resolveTranslation<T extends { language: ApiLanguageCode }>(
  translations: readonly T[],
  preferredLocale: AppLocale,
  primaryLanguage: ApiLanguageCode = 'FR',
): { item: T | null; isFallback: boolean } {
  const preferredCode = toApiLanguage(preferredLocale);
  const exact = translations.find((t) => t.language === preferredCode);
  if (exact) {
    return { item: exact, isFallback: false };
  }
  const primary = translations.find((t) => t.language === primaryLanguage);
  if (primary) {
    return { item: primary, isFallback: true };
  }
  const firstAvailable = translations[0] ?? null;
  return { item: firstAvailable, isFallback: firstAvailable !== null };
}

// TRA-05 : Formatage de date imposé sur le fuseau Africa/Ouagadougou (GMT)
export function formatOuagadougouDate(
  value: string | Date | null | undefined,
  locale: AppLocale,
  includeTime = true,
): string {
  if (!value) {
    return '—';
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'fr-FR', {
    timeZone: 'Africa/Ouagadougou',
    dateStyle: 'medium',
    timeStyle: includeTime ? 'short' : undefined,
  }).format(date);
}
