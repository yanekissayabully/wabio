import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { REQUIREMENT_KEYS } from '@/lib/pipelines'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// PATCH: переименовать и/или переставить (order — обычно среднее между
// соседями с фронта, см. drag-and-drop колонок).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const stage = await db.pipelineStage.findUnique({ where: { id } })
  if (!stage || stage.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}
  if (typeof body?.name === 'string' && body.name.trim()) {
    const name = body.name.trim()
    // Переименование в название, которое уже есть у другого этапа этой воронки, — запрещаем (иначе две одинаковые колонки).
    const clash = await db.pipelineStage.findFirst({ where: { pipelineId: stage.pipelineId, id: { not: stage.id }, name: { equals: name, mode: 'insensitive' } }, select: { id: true } })
    if (clash) return Response.json({ error: 'duplicate_name', message: 'Этап с таким названием уже есть в этой воронке' }, { status: 409 })
    data.name = name
  }
  if (typeof body?.order === 'number') data.order = body.order
  // Подсказка менеджеру по этапу (как в amoCRM) — необязательное поле,
  // пустая строка снимает подсказку.
  if (typeof body?.description === 'string') data.description = body.description.trim() || null
  // Обязательные поля для перехода на этап: budget, assignee, contactName, field:<id>.
  if (Array.isArray(body?.requiredFields)) {
    data.requiredFields = [...new Set((body.requiredFields as unknown[]).map(String).filter((f) => REQUIREMENT_KEYS.includes(f) || /^field:[a-z0-9]+$/i.test(f)))].slice(0, 20)
  }

  const updated = await db.pipelineStage.update({ where: { id }, data })
  return Response.json({ ok: true, stage: updated })
}

// DELETE: удалить колонку — но не системную (won/lost, должен остаться хотя
// бы один такой этап) и не ту, где ещё есть сделки (в базе стоит onDelete:
// Restrict — ловим здесь и отвечаем понятным сообщением).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const stage = await db.pipelineStage.findUnique({ where: { id } })
  if (!stage || stage.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  if (stage.isWon || stage.isLost) {
    const sameKind = await db.pipelineStage.count({ where: { pipelineId: stage.pipelineId, isWon: stage.isWon, isLost: stage.isLost } })
    if (sameKind <= 1) {
      return Response.json({ error: 'last_system_stage', message: 'Должен остаться хотя бы один такой системный этап' }, { status: 400 })
    }
  }

  const dealsCount = await db.deal.count({ where: { stageId: id } })
  if (dealsCount > 0) {
    return Response.json({ error: 'has_deals', message: `На этом этапе ещё ${dealsCount} сделок(и) — сначала перенесите их на другой этап` }, { status: 400 })
  }

  await db.pipelineStage.delete({ where: { id } })
  return Response.json({ ok: true })
}
