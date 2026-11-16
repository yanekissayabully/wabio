import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { gateLimit } from '@/lib/billing'
import { auth } from '@/lib/auth/server'
import { normalizeWaId } from '@/lib/phone'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: контакты компании — список для создания сделки и для выбора
// получателей рассылки (там же нужны теги и последняя сделка контакта —
// чтобы фильтровать аудиторию по тегу/этапу/ответственному).
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const contacts = await db.contact.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { lastMessageAt: 'desc' },
    select: {
      id: true, name: true, waId: true, channel: true, username: true,
      tagLinks: { select: { tag: { select: { id: true, name: true, color: true } } } },
      deals: { orderBy: { createdAt: 'desc' }, take: 1, select: { stageId: true, assigneeId: true, createdAt: true } },
    },
  })
  return Response.json({
    contacts: contacts.map((c) => ({
      id: c.id,
      name: c.name,
      waId: c.waId,
      channel: c.channel,
      username: c.username,
      tags: c.tagLinks.map((l) => l.tag),
      stageId: c.deals[0]?.stageId ?? null,
      assigneeId: c.deals[0]?.assigneeId ?? null,
      dealCreatedAt: c.deals[0]?.createdAt ?? null,
    })),
  })
}

// POST: завести контакт вручную (лид, который ещё не писал в WhatsApp сам —
// например, узнали номер по телефону/с сайта). Нужен для ручного создания
// сделки "с нуля", без ожидания первого входящего сообщения.
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const waId = normalizeWaId(String(body?.waId ?? ''))
  const name = String(body?.name ?? '').trim() || null
  if (!waId || waId.length < 8) {
    return Response.json({ error: 'invalid_phone', message: 'Укажите номер телефона в международном формате' }, { status: 400 })
  }

  const existing = await db.contact.findUnique({ where: { companyId_waId: { companyId: dbUser.companyId, waId } } })
  if (existing) {
    return Response.json({ ok: true, contact: existing, existed: true })
  }

  const limitBlocked = await gateLimit(dbUser.companyId, 'contacts')
  if (limitBlocked) return limitBlocked

  const contact = await db.contact.create({ data: { companyId: dbUser.companyId, waId, name } })
  return Response.json({ ok: true, contact, existed: false })
}
