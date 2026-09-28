import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { CACHE_SHORT_HEADERS } from '@/lib/cache'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: этапы воронки компании, по порядку
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const stages = await db.pipelineStage.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { order: 'asc' },
  })
  return Response.json({ stages }, { headers: CACHE_SHORT_HEADERS })
}

// POST: новая колонка. afterStageId — вставить сразу после этого этапа
// (order = среднее между соседями), без него — добавить в конец.
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  if (!name) return Response.json({ error: 'invalid_name' }, { status: 400 })

  const stages = await db.pipelineStage.findMany({ where: { companyId: dbUser.companyId }, orderBy: { order: 'asc' } })

  let order: number
  if (body?.afterStageId) {
    const idx = stages.findIndex((s) => s.id === body.afterStageId)
    const after = stages[idx]
    const before = stages[idx + 1]
    order = after ? (before ? (after.order + before.order) / 2 : after.order + 100) : (stages[0]?.order ?? 100) - 100
  } else {
    // по умолчанию — перед первым системным (won/lost) этапом, если такой есть
    const firstSystemIdx = stages.findIndex((s) => s.isWon || s.isLost)
    if (firstSystemIdx > 0) {
      const before = stages[firstSystemIdx - 1]
      const after = stages[firstSystemIdx]
      order = (before.order + after.order) / 2
    } else {
      order = (stages.at(-1)?.order ?? 0) + 100
    }
  }

  const stage = await db.pipelineStage.create({ data: { companyId: dbUser.companyId, name, order } })
  return Response.json({ ok: true, stage })
}
