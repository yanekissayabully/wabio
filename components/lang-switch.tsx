'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const STORAGE_KEY = 'wabio-locale' // тот же ключ, что и у LocaleProvider (lib/i18n/context.tsx) —
// переключение языка на маркетинговом сайте сразу подхватывается и в /login,
// если посетитель оттуда перейдёт логиниться, не нужно переключать дважды.

// Переключатель RU/ҚАЗ в шапке маркетингового сайта. Публичные страницы
// статические (generateStaticParams), поэтому язык — не runtime-тумблер, а
// отдельное дерево страниц под /kk/... — переключатель просто ведёт на
// зеркальный путь текущей страницы на другом языке.
export function LangSwitch({ locale }: { locale: 'ru' | 'kk' }) {
  const pathname = usePathname() || '/'
  const ruPath = locale === 'kk' ? pathname.replace(/^\/kk/, '') || '/' : pathname
  const kkPath = locale === 'ru' ? `/kk${pathname === '/' ? '' : pathname}` : pathname

  function sync(next: 'ru' | 'kk') {
    try { localStorage.setItem(STORAGE_KEY, next) } catch {}
  }

  return (
    <div className="flex items-center gap-0.5 rounded-full border border-border p-0.5 text-xs font-semibold">
      <Link href={ruPath} onClick={() => sync('ru')} className={`rounded-full px-2.5 py-1 transition ${locale === 'ru' ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:text-foreground'}`}>RU</Link>
      <Link href={kkPath} onClick={() => sync('kk')} className={`rounded-full px-2.5 py-1 transition ${locale === 'kk' ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:text-foreground'}`}>ҚАЗ</Link>
    </div>
  )
}
