import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { aiErrorResponse } from '@/lib/ai'
import { analyzeNow } from '@/lib/ai-scoring'
import { checkRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const maxDuration = 300

// POST { days: 7|30 }: оценить свежие диалоги прямо сейчас и получить AI-выводы для руководителя (владелец и админ).
// Не чаще 6 раз в час на компанию: каждый запуск — десятки запросов к AI.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const days = Number(body?.days) === 30 ? 30 : 7
  if (!(await checkRateLimit(`ai-analyze:${user.companyId}`, 6, 3_600_000))) {
    return Response.json({ error: 'rate_limited', message: 'Анализ можно запускать до 6 раз в час — попробуйте чуть позже' }, { status: 429 })
  }
  try {
    return Response.json(await analyzeNow(user.companyId, user.id, days))
  } catch (e) {
    return aiErrorResponse(e)
  }
}
