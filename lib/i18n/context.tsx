'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { DEFAULT_LOCALE, translations, type Locale } from './translations'
import { translatePhrase } from './phrases'

const STORAGE_KEY = 'wabio-locale'

type Ctx = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: string, vars?: Record<string, string | number>) => string
  /** Перевод по русскому тексту (lib/i18n/phrases.ts); {0}, {1} — подстановки. Неизвестный текст остаётся как есть. */
  tr: (ru: string | null | undefined, ...args: unknown[]) => string
}

const LocaleContext = createContext<Ctx | null>(null)

// Язык хранится только на клиенте (localStorage), без серверных cookie —
// осознанно: почти весь UI живёт в 'use client' компонентах, а серверные
// page.tsx отдают в основном данные, а не текст. Так проще, чем городить
// SSR-локаль ради пары заголовков, и не ломает уже работающие роуты/кеш.
export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved === 'ru' || saved === 'kk' || saved === 'en') setLocaleState(saved)
    } catch {
      // localStorage недоступен (приватный режим и т.п.) — остаёмся на ru
    }
  }, [])

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // не критично — просто не переживёт перезагрузку страницы
    }
  }, [])

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const dict = translations[locale] ?? translations[DEFAULT_LOCALE]
      let str = dict[key] ?? translations[DEFAULT_LOCALE][key] ?? key
      if (vars) for (const [k, v] of Object.entries(vars)) str = str.replaceAll(`{${k}}`, String(v))
      return str
    },
    [locale],
  )

  const tr = useCallback((ru: string | null | undefined, ...args: unknown[]) => translatePhrase(ru, locale, args), [locale])

  return <LocaleContext.Provider value={{ locale, setLocale, t, tr }}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error('useLocale должен использоваться внутри LocaleProvider')
  return ctx
}
