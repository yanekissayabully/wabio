import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { canSeeContact } from '@/lib/chat-access'

export const runtime = 'nodejs'

// PATCH { status: 'SENT' | 'CANCELLED' }: отметить отправленным или отменить. Подписанный документ не меняется.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const doc = await db.document.findUnique({ where: { id } })
  if (!doc || doc.companyId !== user.companyId || (doc.contactId && !(await canSeeContact(user, doc.contactId)))) return Response.json({ error: 'not_found' }, { status: 404 })
  if (doc.status === 'SIGNED') return Response.json({ error: 'signed', message: 'Подписанный документ изменить нельзя' }, { status: 409 })
  const body = await req.json().catch(() => null)
  const status = body?.status === 'SENT' || body?.status === 'CANCELLED' ? body.status : null
  if (!status) return Response.json({ error: 'invalid_status' }, { status: 400 })
  await db.document.update({ where: { id }, data: { status, ...(status === 'CANCELLED' ? { signCode: null } : {}) } })
  return Response.json({ ok: true })
}
