import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

// GET: последние 30 срабатываний правила — когда, по какому клиенту, получилось ли и что пошло не так.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await params
  const automation = await db.automation.findUnique({ where: { id }, select: { companyId: true } })
  if (!automation || automation.companyId !== user.companyId) return Response.json({ error: 'not_found' }, { status: 404 })
  const runs = await db.automationRun.findMany({ where: { automationId: id }, orderBy: { createdAt: 'desc' }, take: 30 })
  const contacts = await db.contact.findMany({ where: { id: { in: [...new Set(runs.map((r) => r.contactId).filter((id): id is string => !!id))] } }, select: { id: true, name: true, username: true, waId: true } })
  const label = new Map(contacts.map((c) => [c.id, c.name || (c.username ? `@${c.username}` : /^\d+$/.test(c.waId) ? `+${c.waId}` : 'Клиент')]))
  return Response.json({
    runs: runs.map((r) => ({ id: r.id, at: r.createdAt, ok: r.ok, detail: r.detail, contactId: r.contactId, contact: (r.contactId && label.get(r.contactId)) || '—' })),
  })
}
