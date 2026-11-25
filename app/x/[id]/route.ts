import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { frameCsp, frameHtml, saveVersion, normalizeManifest, type Mode } from '@/lib/mini-apps'
import { APP_TEMPLATES } from '@/lib/mini-app-templates'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TEMPLATE_UPDATE = 'Обновление шаблона Wabio'

// Сама страница приложения для iframe. Заголовок CSP sandbox (без allow-same-origin) делает её «чужой» для Wabio
// даже на нашем домене: ни cookie, ни сессии, ни запросов в сеть — только мост window.wabio к родительской странице.
// ?mode=public — для публичной страницы /a/<slug> (там разрешены внешние картинки и ссылки).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const mode: Mode = new URL(req.url).searchParams.get('mode') === 'public' ? 'public' : 'internal'
  let app = await db.miniApp.findUnique({ where: { id } })
  if (!app || (mode === 'public' && !app.isPublic)) return new Response('Not found', { status: 404 })
  // Приложение из готового шаблона, которое не меняли через AI (версий нет), получает свежую версию шаблона.
  const tpl = app.templateKey ? APP_TEMPLATES.find((t) => t.key === app!.templateKey)?.ready : undefined
  if (tpl && app.html !== tpl.html && (await db.miniAppVersion.count({ where: { appId: app.id, prompt: { not: TEMPLATE_UPDATE } } })) === 0) {
    app = await saveVersion(app, { html: tpl.html, manifest: normalizeManifest(tpl.manifest) }, TEMPLATE_UPDATE).catch(() => app!)
  }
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
