import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { aiErrorResponse } from '@/lib/ai'
import { agentPreview, sanitizeAgent } from '@/lib/ai-agent'
import { checkRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

// POST { conversation: [{ from: 'client'|'agent', text }], draft?: настройки из формы }: проверить AI-продавца
// без отправки клиентам — владелец пишет как клиент и видит ответ с текущими (ещё не сохранёнными) настройками.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!(await checkRateLimit(`ai-agent-test:${user.companyId}`, 60, 3_600_000))) {
    return Response.json({ error: 'rate_limited', message: 'Слишком много проверок, попробуйте через несколько минут' }, { status: 429 })
  }
  const body = await req.json().catch(() => null)
  const conversation = Array.isArray(body?.conversation)
    ? (body.conversation as { from?: unknown; text?: unknown }[]).map((m) => ({ from: m.from === 'agent' ? ('agent' as const) : ('client' as const), text: String(m.text ?? '') }))
    : []
  const draft = body?.draft && typeof body.draft === 'object' ? sanitizeAgent(body.draft) : undefined
  try {
    return Response.json(await agentPreview(user.companyId, conversation, draft))
  } catch (e) {
    return aiErrorResponse(e)
  }
}
