import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { checkRateLimit } from '@/lib/rate-limit'
import { aiErrorResponse } from '@/lib/ai'
import { buildSetupPlan } from '@/lib/ai-setup'

export const runtime = 'nodejs'
export const maxDuration = 120

// POST { description } → { plan }: AI предлагает воронку, поля, теги и быстрые ответы. Ничего не сохраняет.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!(await checkRateLimit(`ai-setup:${user.companyId}`, 10, 60 * 60_000))) return Response.json({ error: 'rate_limited', message: 'Не больше 10 планов в час' }, { status: 429 })
  const body = await req.json().catch(() => null)
  try {
    return Response.json({ plan: await buildSetupPlan(user.companyId, String(body?.description ?? '')) })
  } catch (e) {
    return aiErrorResponse(e)
  }
}
