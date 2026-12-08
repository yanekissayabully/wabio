import type { Metadata } from 'next'
import { WabiopediaView } from '@/components/wabiopedia-view'
import { chaptersEn, searchIndexEn } from '@/lib/wabiopedia/content.en'
import { wabiopediaMetadata, wabiopediaStaticParams } from '@/lib/wabiopedia/route-helpers'

// English Wabiopedia — the same tree as app/wabiopedia and app/kk/wabiopedia (rendering shared via
// components/wabiopedia-view.tsx), content from lib/wabiopedia/content.en.ts.
export async function generateStaticParams() {
  return wabiopediaStaticParams(chaptersEn)
}
export const dynamic = 'force-static'

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const { slug = [] } = await params
  return wabiopediaMetadata({
    chapters: chaptersEn, slug, basePath: '/en/wabiopedia', brandSuffix: ' — Wabiopedia — Wabio',
    defaultTitle: 'Wabiopedia — the Wabio knowledge base',
    defaultDescription: 'Complete Wabio documentation: connecting WhatsApp, Instagram and Telegram, chats, deals, automation, AI, documents, team and analytics.',
  })
}

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params
  return <WabiopediaView chapters={chaptersEn} searchIndex={searchIndexEn} basePath="/en/wabiopedia" locale="en" slug={slug} />
}
