'use client'

import { LOCALES } from '@/lib/i18n/translations'
import { useLocale } from '@/lib/i18n/context'

// Переключатель RU / ҚАЗ. Сохраняется в localStorage (см. lib/i18n/context) —
// личная настройка каждого пользователя в этом браузере, как и в остальном
// продукте (папки чатов, закрепления и т.п. тоже персональные, не общие).
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { locale, setLocale } = useLocale()
  return (
    <div className={`inline-flex rounded-full border border-border bg-card p-0.5 text-xs font-semibold ${className}`}>
      {LOCALES.map((l) => (
        <button
          key={l.code}
          onClick={() => setLocale(l.code)}
          className={`rounded-full px-2.5 py-1 transition ${locale === l.code ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:text-foreground'}`}
        >
          {l.label}
        </button>
      ))}
    </div>
  )
}
