import { NextRequest } from 'next/server'
import type { PayMethod, PaymentKind } from '@prisma/client'
import { requireAnyUser } from '@/lib/auth/bearer'
import { canSeeContact } from '@/lib/chat-access'
import { addManualPayment, paymentSummary } from '@/lib/payments'

export const runtime = 'nodejs'

const METHODS: PayMethod[] = ['CASH', 'TRANSFER', 'KASPI', 'CARD', 'OTHER']

// GET ?contactId=: оплаты и сводка по сделке клиента (сумма, оплачено, долг).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const contactId = new URL(req.url).searchParams.get('contactId') ?? ''
  if (!contactId || !(await canSeeContact(user, contactId))) return Response.json({ error: 'forbidden' }, { status: 403 })
  return Response.json(await paymentSummary(user.companyId, contactId))
}

// POST { contactId, amount, method, kind, note }: отметить оплату или возврат вручную (сразу подтверждено).
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null)
  const contactId = String(body?.contactId ?? '')
  if (!contactId || !(await canSeeContact(user, contactId))) return Response.json({ error: 'forbidden' }, { status: 403 })
  const amount = Math.round(Number(body?.amount))
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000_000) return Response.json({ error: 'invalid_amount', message: 'Укажите сумму больше нуля' }, { status: 400 })
  const method: PayMethod = METHODS.includes(body?.method) ? body.method : 'KASPI'
  const kind: PaymentKind = body?.kind === 'REFUND' ? 'REFUND' : 'PAYMENT'
  const payment = await addManualPayment({ companyId: user.companyId, userId: user.id, contactId, amount, method, kind, note: String(body?.note ?? '') })
  return Response.json({ payment })
}
