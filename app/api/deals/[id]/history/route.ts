import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// GET: журнал изменений одной сделки — видно всей команде (не только
// админам, в отличие от общего "Журнала действий" компании), чтобы можно
// было отследить, кто и когда менял этап/ответственного/бюджет и т.д.
// Берём записи ActivityLog по этой конкретной сделке (журнал уже пишет
// абсолютно все create/update по всем моделям — см. lib/activity-log.ts).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const deal = await db.deal.findUnique({ where: { id }, select: { companyId: true } })
  if (!deal || deal.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const entries = await db.activityLog.findMany({
    where: { model: 'Deal', recordId: id },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  // Названия этапов, упомянутых в журнале (в том числе этапов другой воронки, куда сделку переносили).
  const stageIds = new Set<string>()
  for (const e of entries) for (const v of [e.before, e.after]) {
    const id = v && typeof v === 'object' ? (v as Record<string, unknown>).stageId : null
    if (typeof id === 'string') stageIds.add(id)
  }
  const stageRows = stageIds.size
    ? await db.pipelineStage.findMany({ where: { id: { in: [...stageIds] }, pipeline: { companyId: dbUser.companyId } }, select: { id: true, name: true, pipeline: { select: { name: true } } } })
    : []
  const stageNames = Object.fromEntries(stageRows.map((s) => [s.id, { name: s.name, pipeline: s.pipeline.name }]))

  return Response.json({
    stageNames,
    entries: entries.map((e) => ({
      id: e.id,
      actorName: e.actorName,
      action: e.action,
      before: e.before,
      after: e.after,
      createdAt: e.createdAt.toISOString(),
    })),
  })
}
