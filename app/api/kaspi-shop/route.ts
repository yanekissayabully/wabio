import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { KaspiError, STATUS_LABELS, checkKaspiToken, saveKaspiToken } from '@/lib/kaspi-shop'

export const runtime = 'nodejs'

const isAdmin = (role: string) => role === 'OWNER' || role === 'ADMIN'

// GET: подключение Kaspi Магазина, последние заказы, этапы и одобренные шаблоны для настроек.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!isAdmin(user.role)) return Response.json({ error: 'forbidden' }, { status: 403 })
  const companyId = user.companyId
  const [shop, orders, stages, pipelines, templates] = await Promise.all([
    db.kaspiShop.findUnique({ where: { companyId } }),
    db.kaspiOrder.findMany({ where: { companyId }, orderBy: { orderedAt: 'desc' }, take: 50 }),
    db.pipelineStage.findMany({ where: { companyId, isWon: false, isLost: false }, orderBy: { order: 'asc' }, select: { id: true, name: true, pipelineId: true } }),
    db.pipeline.findMany({ where: { companyId }, orderBy: { order: 'asc' }, select: { id: true, name: true } }),
    db.template.findMany({ where: { companyId, status: 'APPROVED' }, select: { id: true, name: true, displayName: true, body: true } }),
  ])
  return Response.json({
    shop: shop ? { tokenLast4: shop.tokenLast4, enabled: shop.enabled, stageId: shop.stageId, autoAccept: shop.autoAccept, newOrderTemplateId: shop.newOrderTemplateId, doneTemplateId: shop.doneTemplateId, lastSyncAt: shop.lastSyncAt, lastError: shop.lastError } : null,
    orders: orders.map((o) => ({ id: o.id, code: o.code, status: o.status, statusLabel: STATUS_LABELS[o.status] ?? o.status, total: o.total, customerName: o.customerName, contactId: o.contactId, orderedAt: o.orderedAt })),
    stages: stages.map((s) => ({ ...s, label: pipelines.length > 1 ? `${pipelines.find((p) => p.id === s.pipelineId)?.name ?? ''} · ${s.name}` : s.name })),
    templates: templates.map((t) => ({ id: t.id, name: t.displayName || t.name, body: t.body })),
  })
}

// PUT { token?, enabled?, stageId?, autoAccept?, newOrderTemplateId?, doneTemplateId? }
// Новый токен сначала проверяется запросом к Kaspi.
export async function PUT(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!isAdmin(user.role)) return Response.json({ error: 'forbidden' }, { status: 403 })
  const companyId = user.companyId
  const body = await req.json().catch(() => null)

  if (typeof body?.token === 'string' && body.token.trim()) {
    const token = body.token.trim()
    if (token.length < 10 || token.length > 500 || /\s/.test(token)) return Response.json({ error: 'invalid', message: 'Это не похоже на токен Kaspi' }, { status: 400 })
    try {
      await checkKaspiToken(token)
    } catch (e) {
      return Response.json({ error: 'kaspi', message: e instanceof KaspiError ? e.message : 'Не удалось проверить токен' }, { status: 400 })
    }
    await saveKaspiToken(companyId, token)
  }
  if (!(await db.kaspiShop.findUnique({ where: { companyId } }))) return Response.json({ error: 'not_connected', message: 'Сначала вставьте токен' }, { status: 400 })

  const own = async (model: 'stage' | 'template', id: unknown) => {
    if (typeof id !== 'string' || !id) return null
    const row = model === 'stage' ? await db.pipelineStage.findFirst({ where: { id, companyId } }) : await db.template.findFirst({ where: { id, companyId } })
    return row ? id : null
  }
  const data: Record<string, unknown> = {}
  if (typeof body?.enabled === 'boolean') data.enabled = body.enabled
  if (typeof body?.autoAccept === 'boolean') data.autoAccept = body.autoAccept
  if ('stageId' in (body ?? {})) data.stageId = await own('stage', body.stageId)
  if ('newOrderTemplateId' in (body ?? {})) data.newOrderTemplateId = await own('template', body.newOrderTemplateId)
  if ('doneTemplateId' in (body ?? {})) data.doneTemplateId = await own('template', body.doneTemplateId)
  await db.kaspiShop.update({ where: { companyId }, data })
  return Response.json({ ok: true })
}

// DELETE: отключить магазин (заказы и сделки остаются).
export async function DELETE(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!isAdmin(user.role)) return Response.json({ error: 'forbidden' }, { status: 403 })
  await db.kaspiShop.deleteMany({ where: { companyId: user.companyId } })
  return Response.json({ ok: true })
}
