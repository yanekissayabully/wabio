import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { canSeeContact } from '@/lib/chat-access'
import { sanitizeItems, setDealItems } from '@/lib/catalog'

export const runtime = 'nodejs'

async function load(req: NextRequest, params: Promise<{ id: string }>) {
  const user = await requireAnyUser(req)
  if (!user) return { error: Response.json({ error: 'unauthorized' }, { status: 401 }) }
  const { id } = await params
  const deal = await db.deal.findUnique({ where: { id }, select: { id: true, companyId: true, contactId: true, budget: true } })
  if (!deal || deal.companyId !== user.companyId || !(await canSeeContact(user, deal.contactId))) return { error: Response.json({ error: 'forbidden' }, { status: 403 }) }
  return { user, deal }
}

// GET: позиции сделки.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load(req, params)
  if ('error' in r) return r.error
  const items = await db.dealItem.findMany({ where: { dealId: r.deal.id }, orderBy: { order: 'asc' } })
  return Response.json({ items, budget: r.deal.budget })
}

// PUT { items: [{ productId?, name, qty, unit, price }] }: заменить позиции; сумма сделки пересчитывается.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load(req, params)
  if ('error' in r) return r.error
  const body = await req.json().catch(() => null)
  const items = sanitizeItems(body?.items)
  if (typeof items === 'string') return Response.json({ error: 'invalid', message: items }, { status: 400 })
  const saved = await setDealItems(r.user.companyId, r.deal.id, items)
  const deal = await db.deal.findUnique({ where: { id: r.deal.id }, select: { budget: true } })
  return Response.json({ items: saved, budget: deal?.budget ?? null })
}
