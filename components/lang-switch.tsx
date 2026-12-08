'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const STORAGE_KEY = 'wabio-locale' // тот же ключ, что и у LocaleProvider (lib/i18n/context.tsx) —
// переключение языка на маркетинговом сайте сразу подхватывается и в /login,
// если посетитель оттуда перейдёт логиниться, не нужно переключать дважды.

type SiteLocale = 'ru' | 'kk' | 'en'
const LOCALES: { code: SiteLocale; label: string }[] = [
  { code: 'ru', label: 'RU' },
  { code: 'kk', label: 'ҚАЗ' },
  { code: 'en', label: 'EN' },
]

// Переключатель RU/ҚАЗ/EN в шапке маркетингового сайта. Публичные страницы
// статические (generateStaticParams), поэтому язык — не runtime-тумблер, а
// отдельное дерево страниц под /kk/... и /en/... — переключатель просто ведёт на
// зеркальный путь текущей страницы на другом языке.
export function LangSwitch({ locale }: { locale: SiteLocale }) {
  const pathname = usePathname() || '/'
  const bare = pathname.replace(/^\/(kk|en)(?=\/|$)/, '') || '/'
  const href = (code: SiteLocale) => (code === 'ru' ? bare : `/${code}${bare === '/' ? '' : bare}`)

  function sync(next: SiteLocale) {
    // Интерфейс CRM есть только на русском и казахском — английский сайт не меняет язык приложения.
    if (next === 'en') return
    try { localStorage.setItem(STORAGE_KEY, next) } catch {}
  }

  return (
    <div className="flex items-center gap-0.5 rounded-full border border-border p-0.5 text-xs font-semibold">
      {LOCALES.map((l) => (
        <Link key={l.code} href={href(l.code)} hrefLang={l.code} onClick={() => sync(l.code)} className={`rounded-full px-2.5 py-1 transition ${locale === l.code ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{l.label}</Link>
      ))}
    </div>
  )
}
