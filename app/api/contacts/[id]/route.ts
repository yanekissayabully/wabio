import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { contactCode, dealCode, rankByGroup } from '@/lib/ids'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: карточка контакта — данные + история сделок
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const contact = await db.contact.findUnique({
    where: { id },
    include: {
      deals: {
        orderBy: { createdAt: 'desc' },
        include: { pipelineStage: true, assignee: { select: { id: true, name: true, email: true } } },
      },
      tagLinks: { include: { tag: true } },
      customValues: true,
    },
  })
  if (!contact || contact.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  // Сквозной номер (W-0007-C-0012) — см. lib/ids.ts. Компания и сам контакт
  // считаются по счётчикам в базе, сделки контакта — локально по уже
  // загруженному списку (дополнительный запрос не нужен).
  const company = await db.company.findUnique({ where: { id: contact.companyId }, select: { createdAt: true } })
  const companySeq = company ? (await db.company.count({ where: { createdAt: { lt: company.createdAt } } })) + 1 : 0
  const contactSeq = (await db.contact.count({ where: { companyId: contact.companyId, createdAt: { lt: contact.createdAt } } })) + 1
  const dealSeqById = rankByGroup(contact.deals, (d) => d.contactId)

  return Response.json({
    contact: {
      ...contact,
      tags: contact.tagLinks.map((l) => l.tag),
      tagLinks: undefined,
      code: contactCode(companySeq, contactSeq),
      deals: contact.deals.map((d) => ({ ...d, code: dealCode(companySeq, contactSeq, dealSeqById.get(d.id) ?? 0) })),
    },
  })
}

// PATCH: редактирование карточки контакта — имя + значения доп. полей
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const contact = await db.contact.findUnique({ where: { id } })
  if (!contact || contact.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}
  if (typeof body?.name === 'string') data.name = body.name.trim() || null

  const updated = await db.contact.update({ where: { id }, data })

  // Значения доп. полей — body.customValues: [{ fieldId, value }], тот же
  // паттерн, что и у сделок.
  if (Array.isArray(body?.customValues)) {
    for (const cv of body.customValues) {
      if (!cv?.fieldId) continue
      await db.contactCustomValue.upsert({
        where: { contactId_fieldId: { contactId: id, fieldId: cv.fieldId } },
        update: { value: cv.value ?? null },
        create: { contactId: id, fieldId: cv.fieldId, value: cv.value ?? null },
      })
    }
  }

  return Response.json({ ok: true, contact: updated })
}
