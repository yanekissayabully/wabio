import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { checkRateLimit } from '@/lib/rate-limit'
import { aiErrorResponse } from '@/lib/ai'
import { buildAutomationPlan } from '@/lib/ai-automations'

export const runtime = 'nodejs'
export const maxDuration = 120

// POST { request } → { plan }: AI предлагает правила автоматизаций по описанию словами. Ничего не сохраняет.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!(await checkRateLimit(`ai-automations:${user.companyId}`, 20, 60 * 60_000))) return Response.json({ error: 'rate_limited', message: 'Не больше 20 запросов в час' }, { status: 429 })
  const body = await req.json().catch(() => null)
  try {
    return Response.json({ plan: await buildAutomationPlan(user.companyId, String(body?.request ?? '')) })
  } catch (e) {
    return aiErrorResponse(e)
  }
}
