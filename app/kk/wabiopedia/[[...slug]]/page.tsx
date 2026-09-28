import type { Metadata } from 'next'
import { WabiopediaView } from '@/components/wabiopedia-view'
import { chaptersKk, searchIndexKk } from '@/lib/wabiopedia/content.kk'
import { wabiopediaMetadata, wabiopediaStaticParams } from '@/lib/wabiopedia/route-helpers'

// Вабиопедияның қазақша нұсқасы — app/wabiopedia/[[...slug]]/page.tsx
// айнасы (сол жол құрылымы мен рендер логикасы, components/wabiopedia-view.tsx
// арқылы ортақ), тек контент lib/wabiopedia/content.kk.ts файлынан.
export async function generateStaticParams() {
  return wabiopediaStaticParams(chaptersKk)
}
export const dynamic = 'force-static'

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const { slug = [] } = await params
  return wabiopediaMetadata({
    chapters: chaptersKk, slug, basePath: '/kk/wabiopedia', altBasePath: '/wabiopedia', altLang: 'ru', brandSuffix: ' — Вабиопедия — Wabio',
    defaultTitle: 'Вабиопедия — Wabio білім базасы',
    defaultDescription: 'Wabio-мен жұмыс істеу бойынша толық құжаттама: WhatsApp қосу, чаттар, мәмілелер, автоматтандыру, команда және аналитика.',
  })
}

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params
  return <WabiopediaView chapters={chaptersKk} searchIndex={searchIndexKk} basePath="/kk/wabiopedia" locale="kk" slug={slug} />
}
