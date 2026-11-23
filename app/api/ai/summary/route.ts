import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { canSeeContact } from '@/lib/chat-access'
import { checkRateLimit } from '@/lib/rate-limit'
import { aiErrorResponse, summarizeChat } from '@/lib/ai'

export const runtime = 'nodejs'
export const maxDuration = 60

// POST { contactId } → { summary }: сводка переписки — что хочет клиент, на чём остановились, следующий шаг.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null)
  const contactId = String(body?.contactId ?? '')
  if (!contactId || !(await canSeeContact(user, contactId))) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!(await checkRateLimit(`ai:${user.companyId}`, 60, 60_000))) return Response.json({ error: 'rate_limited', message: 'Слишком много запросов к AI, подождите минуту' }, { status: 429 })
  try {
    return Response.json({ summary: await summarizeChat(user.companyId, contactId) })
  } catch (e) {
    return aiErrorResponse(e)
  }
}
