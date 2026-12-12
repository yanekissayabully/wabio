import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { canSeeContact } from '@/lib/chat-access'
import { checkRateLimit } from '@/lib/rate-limit'
import { aiErrorResponse } from '@/lib/ai'
import { applyFill, suggestFill } from '@/lib/ai-fill'

export const runtime = 'nodejs'
export const maxDuration = 60

// Кнопка «Заполнить из переписки» в карточке сделки.
// POST { dealId } → { suggestions }: что AI нашёл в чате для полей сделки и контакта.
// PUT { dealId, items: [{ key, value }] } → { applied }: записать то, что менеджер отметил.
async function access(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return { error: Response.json({ error: 'unauthorized' }, { status: 401 }) }
  const body = await req.json().catch(() => null)
  const dealId = String(body?.dealId ?? '')
  const deal = dealId ? await db.deal.findUnique({ where: { id: dealId }, select: { companyId: true, contactId: true } }) : null
  if (!deal || deal.companyId !== user.companyId || !(await canSeeContact(user, deal.contactId))) return { error: Response.json({ error: 'forbidden' }, { status: 403 }) }
  return { user, body, dealId }
}

export async function POST(req: NextRequest) {
  const a = await access(req)
  if (a.error) return a.error
  if (!(await checkRateLimit(`ai:${a.user.companyId}`, 60, 60_000))) return Response.json({ error: 'rate_limited', message: 'Слишком много запросов к AI, подождите минуту' }, { status: 429 })
  try {
    const { suggestions } = await suggestFill(a.user.companyId, a.dealId)
    return Response.json({ suggestions })
  } catch (e) {
    return aiErrorResponse(e)
  }
}

export async function PUT(req: NextRequest) {
  const a = await access(req)
  if (a.error) return a.error
  const items = Array.isArray(a.body?.items) ? a.body.items.slice(0, 100) : []
  const { applied } = await applyFill(a.user.companyId, a.dealId, items)
  return Response.json({ applied })
}
