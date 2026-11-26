import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { CACHE_SHORT_HEADERS } from '@/lib/cache'
import { defaultPipeline } from '@/lib/pipelines'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: этапы всех воронок компании (у каждого pipelineId) и сами воронки по порядку.
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  await defaultPipeline(dbUser.companyId) // у старых компаний без воронок — создаём основную
  const [stages, pipelines] = await Promise.all([
    db.pipelineStage.findMany({ where: { companyId: dbUser.companyId }, orderBy: { order: 'asc' } }),
    db.pipeline.findMany({ where: { companyId: dbUser.companyId }, orderBy: { order: 'asc' } }),
  ])
  return Response.json({ stages, pipelines }, { headers: CACHE_SHORT_HEADERS })
}

// POST: новая колонка. afterStageId — вставить сразу после этого этапа
// (order = среднее между соседями), без него — добавить в конец.
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  if (!name) return Response.json({ error: 'invalid_name' }, { status: 400 })

  // Воронка: из запроса (своей компании) или основная.
  const requested = typeof body?.pipelineId === 'string' ? await db.pipeline.findUnique({ where: { id: body.pipelineId } }) : null
  const pipeline = requested && requested.companyId === dbUser.companyId ? requested : await defaultPipeline(dbUser.companyId)
  const stages = await db.pipelineStage.findMany({ where: { pipelineId: pipeline.id }, orderBy: { order: 'asc' } })
  // Два одинаковых этапа в одной воронке нельзя различить ни на доске, ни в фильтрах и отчётах.
  if (stages.some((s) => s.name.trim().toLowerCase() === name.toLowerCase())) {
    return Response.json({ error: 'duplicate_name', message: 'Этап с таким названием уже есть в этой воронке' }, { status: 409 })
  }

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

  const stage = await db.pipelineStage.create({ data: { companyId: dbUser.companyId, pipelineId: pipeline.id, name, order } })
  return Response.json({ ok: true, stage })
}
