import { NextRequest } from 'next/server'
import type { DocumentType } from '@prisma/client'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { canSeeContact } from '@/lib/chat-access'
import { createDocument, documentUrl, normalizeItems, signPhrase } from '@/lib/documents'
import { binProblem, normalizeBin } from '@/lib/item-input'

export const runtime = 'nodejs'

const TYPES: DocumentType[] = ['QUOTE', 'INVOICE', 'CONTRACT', 'ACT']

const view = (d: { id: string; type: DocumentType; number: number; status: string; total: number; token: string; signCode: string | null; signedAt: Date | null; createdAt: Date }) => ({
  id: d.id, type: d.type, number: d.number, status: d.status, total: d.total, signedAt: d.signedAt, createdAt: d.createdAt,
  url: documentUrl(d.token), signPhrase: signPhrase(d),
})

// GET ?contactId=: документы клиента (новые сверху).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const contactId = new URL(req.url).searchParams.get('contactId') ?? ''
  if (!contactId || !(await canSeeContact(user, contactId))) return Response.json({ error: 'forbidden' }, { status: 403 })
  const docs = await db.document.findMany({ where: { companyId: user.companyId, contactId }, orderBy: { createdAt: 'desc' }, take: 50 })
  return Response.json({ documents: docs.map(view) })
}

// POST { contactId, type, items, clientName, clientBin, clientAddress, note }: создать документ по чату клиента.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null)
  const contactId = String(body?.contactId ?? '')
  if (!contactId || !(await canSeeContact(user, contactId))) return Response.json({ error: 'forbidden' }, { status: 403 })
  const type = TYPES.includes(body?.type) ? (body.type as DocumentType) : null
  if (!type) return Response.json({ error: 'invalid_type' }, { status: 400 })
  const binError = binProblem(String(body?.clientBin ?? ''))
  if (binError) return Response.json({ error: 'invalid_bin', message: binError }, { status: 400 })
  const items = normalizeItems(body?.items)
  if (!items.length) return Response.json({ error: 'no_items', message: 'Добавьте хотя бы одну позицию с количеством' }, { status: 400 })
  const deal = await db.deal.findFirst({ where: { contactId }, orderBy: { createdAt: 'desc' }, select: { id: true } })
  const doc = await createDocument({
    companyId: user.companyId,
    userId: user.id,
    contactId,
    dealId: deal?.id ?? null,
    type,
    items,
    clientName: String(body?.clientName ?? '').trim(),
    clientBin: normalizeBin(body?.clientBin),
    clientAddress: String(body?.clientAddress ?? '').trim(),
    note: String(body?.note ?? '').trim(),
  })
  return Response.json({ document: view(doc) })
}
