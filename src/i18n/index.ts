import { createI18n } from 'vue-i18n';

import { en } from './en';
import { es } from './es';

export const SUPPORTED_LOCALES = ['es', 'en'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
const STORAGE_KEY = 'arcgis-leon.locale';

function readStoredLocale(): SupportedLocale {
  try {
    const value = globalThis.localStorage?.getItem(STORAGE_KEY);
    return SUPPORTED_LOCALES.includes(value as SupportedLocale) ? value as SupportedLocale : 'es';
  } catch {
    return 'es';
  }
}

export const i18n = createI18n({
  legacy: false,
  locale: readStoredLocale(),
  fallbackLocale: 'es',
  messages: { es, en },
});

export const t = i18n.global.t;
export const locale = i18n.global.locale;

export function setLocale(value: string): void {
  const nextLocale: SupportedLocale = SUPPORTED_LOCALES.includes(value as SupportedLocale)
    ? value as SupportedLocale
    : 'es';
  locale.value = nextLocale;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = nextLocale;
  }
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, nextLocale);
  } catch {
    // Persisting a preference is optional in private or restricted browsing contexts.
  }
}

setLocale(locale.value);
