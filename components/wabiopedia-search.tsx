'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { FileText, Search } from 'lucide-react'
import type { SearchEntry } from '@/lib/wabiopedia/content'

const UI = {
  ru: {
    placeholder: 'Искать по документации — например, «шаблоны» или «этапы сделки»',
    empty: (q: string) => `Ничего не найдено по запросу «${q}». Попробуйте другое слово.`,
  },
  kk: {
    placeholder: 'Құжаттамадан іздеу — мысалы, «үлгілер» немесе «мәміле кезеңдері»',
    empty: (q: string) => `«${q}» сұрауы бойынша ештеңе табылмады. Басқа сөзді қолданып көріңіз.`,
  },
  en: {
    placeholder: 'Search the docs — for example, “templates” or “deal stages”',
    empty: (q: string) => `Nothing found for “${q}”. Try another word.`,
  },
}

// Простой substring-поиск по заголовку/описанию/тексту статьи — для базы
// знаний такого размера полноценный поисковый движок избыточен, а этот
// работает мгновенно и без сторонних библиотек (см. CDN-ограничения артефактов
// в целом по проекту — сторонний JS-поиск сюда бы и не подключить).
export function WabiopediaSearch({ index, basePath = '/wabiopedia', locale = 'ru' }: { index: SearchEntry[]; basePath?: string; locale?: 'ru' | 'kk' | 'en' }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const t = UI[locale]

  const results = useMemo(() => {
    const query = q.trim().toLowerCase()
    if (query.length < 2) return []
    return index
      .map((e) => {
        const inTitle = e.title.toLowerCase().includes(query)
        const inSummary = e.summary.toLowerCase().includes(query)
        const inText = e.text.toLowerCase().includes(query)
        if (!inTitle && !inSummary && !inText) return null
        const score = (inTitle ? 3 : 0) + (inSummary ? 2 : 0) + (inText ? 1 : 0)
        return { e, score }
      })
      .filter((x): x is { e: SearchEntry; score: number } => x !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((x) => x.e)
  }, [q, index])

  return (
    <div className="relative">
      <div className="flex items-center gap-2.5 rounded-full border border-border bg-card px-4 py-3 text-sm transition focus-within:border-primary">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={t.placeholder}
          className="w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground"
        />
      </div>
      {open && q.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-border bg-card p-2 shadow-xl">
          {results.length === 0
            ? <p className="p-4 text-sm text-muted-foreground">{t.empty(q)}</p>
            : results.map((r) => (
              <Link
                key={`${r.chapterSlug}/${r.articleSlug}`}
                href={`${basePath}/${r.chapterSlug}/${r.articleSlug}`}
                className="flex items-start gap-3 rounded-xl px-3 py-2.5 transition hover:bg-muted"
              >
                <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{r.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{r.chapterTitle} · {r.summary}</span>
                </span>
              </Link>
            ))}
        </div>
      )}
    </div>
  )
}
