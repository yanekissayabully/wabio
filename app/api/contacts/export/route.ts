import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { csvResponse } from '@/lib/csv'

export const runtime = 'nodejs'

// GET: экспорт контактов компании в CSV. Необязательный фильтр по тегу —
// ?tagId=, и по дате создания контакта — ?from=&to= (ISO yyyy-mm-dd).
export async function GET(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const tagId = req.nextUrl.searchParams.get('tagId')
  const from = req.nextUrl.searchParams.get('from')
  const to = req.nextUrl.searchParams.get('to')

  const contacts = await db.contact.findMany({
    where: {
      companyId: dbUser.companyId,
      ...(tagId ? { tagLinks: { some: { tagId } } } : {}),
      ...(from || to ? {
        createdAt: {
          ...(from ? { gte: new Date(from) } : {}),
          ...(to ? { lt: new Date(new Date(to).getTime() + 24 * 60 * 60 * 1000) } : {}),
        },
      } : {}),
    },
    orderBy: { createdAt: 'asc' },
    include: { tagLinks: { include: { tag: true } } },
  })

  const rows = [
    ['Имя', 'Телефон', 'Теги', 'Покупок', 'Лояльность', 'Последняя сделка', 'Дата создания'],
    ...contacts.map((c) => [
      c.name ?? '',
      c.waId,
      c.tagLinks.map((l) => l.tag.name).join('; '),
      c.purchaseCount,
      c.loyaltyScore,
      c.lastDealAt ? c.lastDealAt.toISOString().slice(0, 10) : '',
      c.createdAt.toISOString().slice(0, 10),
    ]),
  ]

  return csvResponse(`wabio-contacts-${new Date().toISOString().slice(0, 10)}.csv`, rows)
}
