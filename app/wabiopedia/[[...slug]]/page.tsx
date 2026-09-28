import type { Metadata } from 'next'
import { WabiopediaView } from '@/components/wabiopedia-view'
import { chapters, searchIndex } from '@/lib/wabiopedia/content'
import { wabiopediaMetadata, wabiopediaStaticParams } from '@/lib/wabiopedia/route-helpers'

// Вабиопедия — отдельный, полностью статический раздел сайта (тот же приём
// generateStaticParams + force-static, что и у маркетингового сайта). Сама
// вёрстка и разметка schema.org — в components/wabiopedia-view.tsx, общая с
// казахской версией (app/kk/wabiopedia); здесь только данные + тонкая обёртка.
export async function generateStaticParams() {
  return wabiopediaStaticParams(chapters)
}
export const dynamic = 'force-static'

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const { slug = [] } = await params
  return wabiopediaMetadata({
    chapters, slug, basePath: '/wabiopedia', altBasePath: '/kk/wabiopedia', altLang: 'kk', brandSuffix: ' — Вабиопедия — Wabio',
    defaultTitle: 'Вабиопедия — база знаний Wabio',
    defaultDescription: 'Полная документация по работе с Wabio: подключение WhatsApp, чаты, сделки, автоматизация, команда и аналитика.',
  })
}

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params
  return <WabiopediaView chapters={chapters} searchIndex={searchIndex} basePath="/wabiopedia" locale="ru" slug={slug} />
}
