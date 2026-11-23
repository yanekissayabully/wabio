import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { RpcError, runRpc } from '@/lib/mini-apps'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const runtime = 'nodejs'

// POST { method, args }: вызов window.wabio с публичной страницы /a/<slug> (без входа).
// Что можно посетителю — решает runRpc по manifest приложения; общий лимит — 300 вызовов в час с одного IP.
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const app = await db.miniApp.findUnique({ where: { slug } })
  if (!app || !app.isPublic) return Response.json({ error: 'Страница не найдена' }, { status: 404 })
  const ip = await getClientIp()
  if (!(await checkRateLimit(`app-rpc:${app.id}:${ip}`, 300, 3_600_000))) return Response.json({ error: 'Слишком много запросов, попробуйте позже' }, { status: 429 })
  const body = await req.json().catch(() => null)
  try {
    const result = await runRpc({
      app,
      mode: 'public',
      actor: null,
      method: String(body?.method ?? ''),
      args: Array.isArray(body?.args) ? body.args : [],
      limit: (key, max, windowMs) => checkRateLimit(`${key}:${ip}`, max, windowMs),
    })
    return Response.json({ result })
  } catch (e) {
    if (e instanceof RpcError) return Response.json({ error: e.message }, { status: 400 })
    console.error('public mini-app rpc failed:', e)
    return Response.json({ error: 'Ошибка сервера, попробуйте ещё раз' }, { status: 500 })
  }
}
