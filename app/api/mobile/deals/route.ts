import { requireMobileUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

// GET: сделки компании для мобильного приложения — список, без канбана и
// без сквозной нумерации (lib/ids.ts), это пока не нужно на телефоне.
// Права доступа те же, что в app/api/deals/route.ts: AGENT видит только
// свои и ещё не разобранные сделки.
export async function GET(req: Request) {
  const dbUser = await requireMobileUser(req)
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const where =
    dbUser.role === 'AGENT'
      ? { companyId: dbUser.companyId, OR: [{ assigneeId: dbUser.id }, { assigneeId: null }] }
      : { companyId: dbUser.companyId }

  const [deals, stages] = await Promise.all([
    db.deal.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        budget: true,
        stageId: true,
        updatedAt: true,
        contact: { select: { name: true, waId: true } },
        assignee: { select: { name: true, email: true } },
      },
    }),
    db.pipelineStage.findMany({ where: { companyId: dbUser.companyId }, orderBy: { order: 'asc' }, select: { id: true, name: true, isWon: true, isLost: true } }),
  ])
  const stageById = new Map(stages.map((s) => [s.id, s]))

  return Response.json({
    deals: deals.map((d) => ({
      id: d.id,
      title: d.title,
      budget: d.budget,
      updatedAt: d.updatedAt,
      stage: stageById.get(d.stageId) ?? null,
      contact: d.contact,
      assignee: d.assignee ? (d.assignee.name || d.assignee.email) : null,
    })),
  })
}
