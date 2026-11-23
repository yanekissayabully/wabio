import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { canSeeContact } from '@/lib/chat-access'
import { decidePayment } from '@/lib/payments'

export const runtime = 'nodejs'

// PATCH { decision: 'CONFIRMED' | 'REJECTED', amount? }: решение по чеку Kaspi, который ждёт подтверждения.
// amount — если в чеке сумма распознана неверно, менеджер может поправить её при подтверждении.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const p = await db.payment.findUnique({ where: { id }, select: { companyId: true, contactId: true } })
  if (!p || p.companyId !== user.companyId || (p.contactId && !(await canSeeContact(user, p.contactId)))) return Response.json({ error: 'not_found' }, { status: 404 })
  const body = await req.json().catch(() => null)
  const decision = body?.decision === 'CONFIRMED' || body?.decision === 'REJECTED' ? body.decision : null
  if (!decision) return Response.json({ error: 'invalid_decision' }, { status: 400 })
  const amount = body?.amount !== undefined ? Math.round(Number(body.amount)) : undefined
  return Response.json({ payment: await decidePayment(user.companyId, user.id, id, decision, amount) })
}
