import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

const PAGE_SIZE = 50

async function requirePlatformUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.platformUser.findUnique({ where: { email: session.user.email } })
}

// GET /api/admin/activity-log — журнал действий по ВСЕЙ платформе (все
// компании разом), для команды Wabio в /admin. Та же курсорная пагинация,
// что и в клиентском /api/activity-log, плюс фильтр по конкретной компании.
export async function GET(req: NextRequest) {
  const platformUser = await requirePlatformUser()
  if (!platformUser) return Response.json({ error: 'forbidden' }, { status: 403 })

  const cursor = req.nextUrl.searchParams.get('cursor')
  const model = req.nextUrl.searchParams.get('model')
  const companyId = req.nextUrl.searchParams.get('companyId')

  const entries = await db.activityLog.findMany({
    where: {
      ...(model ? { model } : {}),
      ...(companyId ? { companyId } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  })

  const hasMore = entries.length > PAGE_SIZE
  const page = hasMore ? entries.slice(0, PAGE_SIZE) : entries

  const companyIds = [...new Set(page.map((e) => e.companyId).filter((x): x is string => !!x))]
  const companies = companyIds.length ? await db.company.findMany({ where: { id: { in: companyIds } }, select: { id: true, name: true } }) : []
  const companyNameById = new Map(companies.map((c) => [c.id, c.name]))

  return Response.json({
    entries: page.map((e) => ({
      id: e.id,
      companyId: e.companyId,
      companyName: e.companyId ? companyNameById.get(e.companyId) ?? null : null,
      actorName: e.actorName,
      actorEmail: e.actorEmail,
      model: e.model,
      action: e.action,
      recordId: e.recordId,
      before: e.before,
      after: e.after,
      createdAt: e.createdAt.toISOString(),
    })),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  })
}
