import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { frameCsp, frameHtml, type Mode } from '@/lib/mini-apps'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Сама страница приложения для iframe. Заголовок CSP sandbox (без allow-same-origin) делает её «чужой» для Wabio
// даже на нашем домене: ни cookie, ни сессии, ни запросов в сеть — только мост window.wabio к родительской странице.
// ?mode=public — для публичной страницы /a/<slug> (там разрешены внешние картинки и ссылки).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const mode: Mode = new URL(req.url).searchParams.get('mode') === 'public' ? 'public' : 'internal'
  const app = await db.miniApp.findUnique({ where: { id }, select: { html: true, isPublic: true } })
  if (!app || (mode === 'public' && !app.isPublic)) return new Response('Not found', { status: 404 })
  return new Response(frameHtml(app.html, mode), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': frameCsp(mode),
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}
