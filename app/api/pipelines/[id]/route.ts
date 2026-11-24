import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

async function load(req: NextRequest, params: Promise<{ id: string }>) {
  const user = await requireAnyUser(req)
  if (!user) return { error: Response.json({ error: 'unauthorized' }, { status: 401 }) }
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return { error: Response.json({ error: 'forbidden', message: 'Воронки настраивают владелец и админы' }, { status: 403 }) }
  const { id } = await params
  const pipeline = await db.pipeline.findUnique({ where: { id } })
  if (!pipeline || pipeline.companyId !== user.companyId) return { error: Response.json({ error: 'not_found' }, { status: 404 }) }
  return { user, pipeline }
}

// PATCH { name?, sources?, isDefault?, order? }: переименовать, выбрать номера/аккаунты, заявки с которых падают сюда,
// сделать основной. Один номер — в одной воронке: при привязке он убирается из других.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load(req, params)
  if ('error' in r) return r.error
  const body = await req.json().catch(() => null)
  const data: { name?: string; sources?: string[]; isDefault?: boolean; order?: number } = {}
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim().slice(0, 60)
  if (typeof body?.order === 'number' && Number.isFinite(body.order)) data.order = body.order

  if (Array.isArray(body?.sources)) {
    const ids = [...new Set((body.sources as unknown[]).map(String))]
    const companyId = r.user.companyId
    const [wa, ig, tg] = await Promise.all([
      db.whatsAppAccount.findMany({ where: { companyId, id: { in: ids } }, select: { id: true } }),
      db.instagramAccount.findMany({ where: { companyId, id: { in: ids } }, select: { id: true } }),
      db.telegramAccount.findMany({ where: { companyId, id: { in: ids } }, select: { id: true } }),
    ])
    data.sources = [...wa, ...ig, ...tg].map((a) => a.id)
    const others = await db.pipeline.findMany({ where: { companyId, id: { not: r.pipeline.id } } })
    for (const o of others) {
      const left = o.sources.filter((s) => !data.sources!.includes(s))
      if (left.length !== o.sources.length) await db.pipeline.update({ where: { id: o.id }, data: { sources: left } })
    }
  }
  if (body?.isDefault === true) {
    await db.pipeline.updateMany({ where: { companyId: r.user.companyId }, data: { isDefault: false } })
    data.isDefault = true
  }
  const pipeline = await db.pipeline.update({ where: { id: r.pipeline.id }, data })
  return Response.json({ pipeline })
}

// DELETE: удалить воронку — только пустую и не основную (этапы удаляются вместе с ней).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load(req, params)
  if ('error' in r) return r.error
  if (r.pipeline.isDefault) return Response.json({ error: 'default', message: 'Основную воронку удалить нельзя — сначала сделайте основной другую' }, { status: 400 })
  const deals = await db.deal.count({ where: { pipelineStage: { pipelineId: r.pipeline.id } } })
  if (deals > 0) return Response.json({ error: 'has_deals', message: `В воронке ${deals} сделок — перенесите их в другую воронку` }, { status: 400 })
  const usedBy = await db.automation.findMany({ where: { companyId: r.user.companyId }, select: { name: true, actions: true, triggerConfig: true } })
  const stageIds = (await db.pipelineStage.findMany({ where: { pipelineId: r.pipeline.id }, select: { id: true } })).map((s) => s.id)
  const used = usedBy.filter((a) => stageIds.some((id) => JSON.stringify(a.actions).includes(id) || JSON.stringify(a.triggerConfig).includes(id)))
  if (used.length) return Response.json({ error: 'in_use', message: `Этапы воронки используются в автоматизациях: ${used.map((a) => `«${a.name}»`).join(', ')}` }, { status: 400 })
  await db.pipeline.delete({ where: { id: r.pipeline.id } })
  return Response.json({ ok: true })
}
