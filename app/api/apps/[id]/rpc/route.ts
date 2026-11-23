import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { RpcError, runRpc } from '@/lib/mini-apps'

export const runtime = 'nodejs'

// POST { method, args }: вызов window.wabio из приложения, открытого сотрудником внутри Wabio.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'Войдите в Wabio заново' }, { status: 401 })
  const { id } = await params
  const app = await db.miniApp.findUnique({ where: { id } })
  if (!app || app.companyId !== user.companyId) return Response.json({ error: 'Приложение не найдено' }, { status: 404 })
  const body = await req.json().catch(() => null)
  try {
    const result = await runRpc({
      app,
      mode: 'internal',
      actor: user,
      method: String(body?.method ?? ''),
      args: Array.isArray(body?.args) ? body.args : [],
      limit: async () => true,
    })
    return Response.json({ result })
  } catch (e) {
    if (e instanceof RpcError) return Response.json({ error: e.message }, { status: 400 })
    console.error('mini-app rpc failed:', e)
    return Response.json({ error: 'Ошибка сервера, попробуйте ещё раз' }, { status: 500 })
  }
}
