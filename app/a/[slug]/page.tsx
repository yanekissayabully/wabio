import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { MiniAppFrame } from '@/components/mini-app-frame'

export const dynamic = 'force-dynamic'

async function getApp(slug: string) {
  const app = await db.miniApp.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, isPublic: true, description: true } })
  return app?.isPublic ? app : null
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const app = await getApp((await params).slug)
  return { title: app?.name ?? 'Страница', description: app?.description || undefined, robots: { index: false, follow: false } }
}

// Публичная страница приложения компании (например, онлайн-запись): клиент открывает ссылку из WhatsApp или Instagram.
export default async function PublicAppPage({ params }: { params: Promise<{ slug: string }> }) {
  const app = await getApp((await params).slug)
  if (!app) notFound()
  return (
    <main className="flex h-dvh flex-col bg-[#f6f7f9]">
      <MiniAppFrame src={`/x/${app.id}?mode=public`} rpcUrl={`/api/public-apps/${app.slug}/rpc`} mode="public" className="w-full flex-1 border-0" />
      <p className="shrink-0 py-1.5 text-center text-[11px] text-neutral-400">
        Работает на <a href="https://wabio.kz" target="_blank" rel="noopener" className="underline">Wabio</a>
      </p>
    </main>
  )
}
