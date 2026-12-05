/**
 * Lightweight localisation architecture (English, Hindi, Kannada).
 * Strings are keyed; missing keys fall back to English. Medical and
 * scheme content must be professionally translated before release —
 * the hi/kn bundles below cover navigation chrome only.
 */
import { en, type MessageKey } from '@/locales/en'
import { hi } from '@/locales/hi'
import { kn } from '@/locales/kn'
import { useUiStore, type Locale } from '@/stores/ui'

const bundles: Record<Locale, Partial<Record<MessageKey, string>>> = { en, hi, kn }

export const LOCALE_LABELS: Record<Locale, string> = { en: 'English', hi: 'हिन्दी', kn: 'ಕನ್ನಡ' }

export function translate(locale: Locale, key: MessageKey): string {
  return bundles[locale][key] ?? en[key]
}

export function useT() {
  const locale = useUiStore((s) => s.locale)
  return (key: MessageKey) => translate(locale, key)
}
