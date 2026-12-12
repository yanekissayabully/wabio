import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { canSeeContact } from '@/lib/chat-access'

export const runtime = 'nodejs'

// GET: позиции последней открытой сделки клиента — чтобы счёт или КП заполнились сами.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await params
  if (!(await canSeeContact(user, id))) return Response.json({ error: 'forbidden' }, { status: 403 })
  const deal =
    (await db.deal.findFirst({ where: { contactId: id, companyId: user.companyId, pipelineStage: { isWon: false, isLost: false } }, orderBy: { createdAt: 'desc' }, select: { id: true, title: true, budget: true } })) ??
    (await db.deal.findFirst({ where: { contactId: id, companyId: user.companyId }, orderBy: { createdAt: 'desc' }, select: { id: true, title: true, budget: true } }))
  let items: { name: string; qty: number; unit: string; price: number }[] = deal ? await db.dealItem.findMany({ where: { dealId: deal.id }, orderBy: { order: 'asc' } }) : []
  // Товаров в сделке нет, но сумма есть — одна строка на сумму сделки, чтобы счёт не выходил на 0 ₸.
  if (deal && !items.length && deal.budget) items = [{ name: deal.title || 'Оплата по заказу', qty: 1, unit: 'шт', price: deal.budget }]
  return Response.json({ dealId: deal?.id ?? null, items })
}
