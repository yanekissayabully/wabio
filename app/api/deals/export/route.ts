import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { csvResponse } from '@/lib/csv'

export const runtime = 'nodejs'

// GET: экспорт сделок компании в CSV, включая доп. поля компании как
// отдельные колонки (каждая компания сама решает, какие у неё поля).
// Необязательные фильтры (как на доске сделок) — ?stageId=&assigneeId=&tagId=&from=&to=
// (from/to — по дате создания сделки, ISO yyyy-mm-dd).
export async function GET(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const stageId = req.nextUrl.searchParams.get('stageId')
  const assigneeId = req.nextUrl.searchParams.get('assigneeId')
  const tagId = req.nextUrl.searchParams.get('tagId')
  const from = req.nextUrl.searchParams.get('from')
  const to = req.nextUrl.searchParams.get('to')

  const [deals, customFields] = await Promise.all([
    db.deal.findMany({
      where: {
        companyId: dbUser.companyId,
        ...(stageId ? { stageId } : {}),
        ...(assigneeId ? { assigneeId: assigneeId === 'none' ? null : assigneeId } : {}),
        ...(tagId ? { tagLinks: { some: { tagId } } } : {}),
        ...(from || to ? {
          createdAt: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lt: new Date(new Date(to).getTime() + 24 * 60 * 60 * 1000) } : {}),
          },
        } : {}),
      },
      orderBy: { createdAt: 'asc' },
      include: {
        contact: { select: { name: true, waId: true } },
        assignee: { select: { name: true, email: true } },
        pipelineStage: { select: { name: true } },
        tagLinks: { include: { tag: true } },
        customValues: true,
      },
    }),
    db.dealCustomField.findMany({ where: { companyId: dbUser.companyId }, orderBy: { order: 'asc' } }),
  ])

  const baseHeader = ['Название', 'Контакт', 'Телефон', 'Этап', 'Ответственный', 'Бюджет', 'Теги', 'Источник', 'Канал', 'Дата создания', 'Дата выигрыша', 'Дата проигрыша']
  const header = [...baseHeader, ...customFields.map((f) => f.name)]

  const rows = [
    header,
    ...deals.map((d) => {
      const valueByField = new Map(d.customValues.map((v) => [v.fieldId, v.value]))
      return [
        d.title,
        d.contact.name ?? '',
        d.contact.waId,
        d.pipelineStage.name,
        d.assignee?.name || d.assignee?.email || '',
        d.budget ?? '',
        d.tagLinks.map((l) => l.tag.name).join('; '),
        d.source ?? '',
        d.channel ?? '',
        d.createdAt.toISOString().slice(0, 10),
        d.wonAt ? d.wonAt.toISOString().slice(0, 10) : '',
        d.lostAt ? d.lostAt.toISOString().slice(0, 10) : '',
        ...customFields.map((f) => valueByField.get(f.id) ?? ''),
      ]
    }),
  ]

  return csvResponse(`wabio-deals-${new Date().toISOString().slice(0, 10)}.csv`, rows)
}
