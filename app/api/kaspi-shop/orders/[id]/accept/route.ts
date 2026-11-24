import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { KaspiError, acceptKaspiOrder } from '@/lib/kaspi-shop'

export const runtime = 'nodejs'

// POST: принять заказ в Kaspi (статус «Принят продавцом»).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  try {
    await acceptKaspiOrder(user.companyId, id)
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: 'kaspi', message: e instanceof KaspiError ? e.message : 'Не удалось принять заказ' }, { status: 502 })
  }
}
