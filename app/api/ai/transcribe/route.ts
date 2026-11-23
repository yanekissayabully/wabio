import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { canSeeContact } from '@/lib/chat-access'
import { checkRateLimit } from '@/lib/rate-limit'
import { aiErrorResponse, transcribeMessage } from '@/lib/ai'

export const runtime = 'nodejs'
export const maxDuration = 60

// POST { messageId } → { text }: расшифровка голосового; сохраняется в сообщении и при повторе не тарифицируется.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null)
  const messageId = String(body?.messageId ?? '')
  const message = messageId ? await db.message.findUnique({ where: { id: messageId }, select: { contactId: true } }) : null
  if (!message || !(await canSeeContact(user, message.contactId))) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!(await checkRateLimit(`ai:${user.companyId}`, 60, 60_000))) return Response.json({ error: 'rate_limited', message: 'Слишком много запросов к AI, подождите минуту' }, { status: 429 })
  try {
    return Response.json({ text: await transcribeMessage(user.companyId, messageId) })
  } catch (e) {
    return aiErrorResponse(e)
  }
}
