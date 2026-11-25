import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { createPipeline, defaultPipeline } from '@/lib/pipelines'

export const runtime = 'nodejs'

// GET: воронки компании и подключённые номера/аккаунты — для настройки, куда падают заявки.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  await defaultPipeline(user.companyId)
  const [pipelines, wa, ig, tg] = await Promise.all([
    db.pipeline.findMany({ where: { companyId: user.companyId }, orderBy: { order: 'asc' }, include: { _count: { select: { stages: true } } } }),
    db.whatsAppAccount.findMany({ where: { companyId: user.companyId }, select: { id: true, displayPhoneNumber: true } }),
    db.instagramAccount.findMany({ where: { companyId: user.companyId }, select: { id: true, username: true } }),
    db.telegramAccount.findMany({ where: { companyId: user.companyId }, select: { id: true, username: true } }),
  ])
  const dealCounts = await Promise.all(pipelines.map((p) => db.deal.count({ where: { companyId: user.companyId, pipelineStage: { pipelineId: p.id } } })))
  const sources = [
    ...wa.map((a) => ({ id: a.id, label: `WhatsApp ${a.displayPhoneNumber ?? ''}`.trim() })),
    ...ig.map((a) => ({ id: a.id, label: `Instagram @${a.username ?? ''}` })),
    ...tg.map((a) => ({ id: a.id, label: `Telegram @${a.username ?? ''}` })),
  ]
  return Response.json({ pipelines: pipelines.map((p, i) => ({ ...p, dealCount: dealCounts[i] })), sources })
}

// POST { name }: новая воронка со стартовыми этапами (Новая заявка → В работе → Успешно / Отказ).
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden', message: 'Воронки настраивают владелец и админы' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  if (!name) return Response.json({ error: 'invalid', message: 'Назовите воронку' }, { status: 400 })
  if ((await db.pipeline.count({ where: { companyId: user.companyId } })) >= 20) return Response.json({ error: 'limit', message: 'Не больше 20 воронок' }, { status: 409 })
  await defaultPipeline(user.companyId)
  const pipeline = await createPipeline(user.companyId, name)
  return Response.json({ pipeline })
}
