import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { gateAddon } from '@/lib/billing'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

const PAGE_SIZE = 50

// GET /api/activity-log?cursor=&model=&actorUserId= — журнал действий своей
// компании. Только владелец/админ — рядовому агенту незачем видеть, кто что
// удалял по всей команде. Курсорная пагинация (по id последней записи из
// предыдущей страницы) — обычный skip/take на растущей таблице со временем
// станет всё медленнее пролистывать вглубь истории.
export async function GET(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const addonBlocked = await gateAddon(dbUser.companyId, 'activityLog')
  if (addonBlocked) return addonBlocked

  const cursor = req.nextUrl.searchParams.get('cursor')
  const model = req.nextUrl.searchParams.get('model')
  const actorUserId = req.nextUrl.searchParams.get('actorUserId')

  const entries = await db.activityLog.findMany({
    where: {
      companyId: dbUser.companyId,
      ...(model ? { model } : {}),
      ...(actorUserId ? { actorUserId } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  })

  const hasMore = entries.length > PAGE_SIZE
  const page = hasMore ? entries.slice(0, PAGE_SIZE) : entries

  // Список для фильтра "кто" — вся команда, а не только те, кто уже
  // засветился в текущей странице журнала.
  const team = await db.user.findMany({ where: { companyId: dbUser.companyId }, select: { id: true, name: true, email: true } })

  return Response.json({
    entries: page.map((e) => ({
      id: e.id,
      actorName: e.actorName,
      actorUserId: e.actorUserId,
      model: e.model,
      action: e.action,
      recordId: e.recordId,
      before: e.before,
      after: e.after,
      createdAt: e.createdAt.toISOString(),
    })),
    nextCursor: hasMore ? page[page.length - 1].id : null,
    team,
  })
}
