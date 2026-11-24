import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { KaspiError, syncKaspiShop } from '@/lib/kaspi-shop'
import { checkRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const maxDuration = 120

// POST: забрать заказы Kaspi прямо сейчас (не чаще раза в минуту).
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!(await checkRateLimit(`kaspi-sync:${user.companyId}`, 1, 60_000))) return Response.json({ error: 'rate_limited', message: 'Подождите минуту' }, { status: 429 })
  try {
    return Response.json(await syncKaspiShop(user.companyId))
  } catch (e) {
    return Response.json({ error: 'kaspi', message: e instanceof KaspiError ? e.message : 'Не удалось забрать заказы' }, { status: 502 })
  }
}
