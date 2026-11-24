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
    (await db.deal.findFirst({ where: { contactId: id, companyId: user.companyId, pipelineStage: { isWon: false, isLost: false } }, orderBy: { createdAt: 'desc' }, select: { id: true } })) ??
    (await db.deal.findFirst({ where: { contactId: id, companyId: user.companyId }, orderBy: { createdAt: 'desc' }, select: { id: true } }))
  const items = deal ? await db.dealItem.findMany({ where: { dealId: deal.id }, orderBy: { order: 'asc' } }) : []
  return Response.json({ dealId: deal?.id ?? null, items })
}
