import { NextRequest, after } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { dealCode } from '@/lib/ids'
import { dispatchStageEvent } from '@/lib/capi'
import { dealPaid, missingRequirements } from '@/lib/pipelines'
import { onStageChanged } from '@/lib/deal-events'

export const runtime = 'nodejs'

const EDITABLE_FIELDS = [
  'title', 'stageId', 'isWorkingChat', 'chatStatus', 'assigneeId', 'budget', 'lossReason', 'lossReasonOther',
  'preorderAt', 'equipmentTypes', 'extraSaleNotes', 'interestedIn', 'paymentMethod',
  'deliveryAddress', 'deliveryMethod', 'source', 'channel', 'utmSource', 'nps',
] as const

// GET: одна сделка со всеми связями — для карточки сделки (канбан и чат используют одну и ту же)
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const deal = await db.deal.findUnique({
    where: { id },
    include: {
      contact: { select: { id: true, name: true, waId: true } },
      assignee: { select: { id: true, name: true, email: true } },
      pipelineStage: true,
      customValues: true,
      tagLinks: { include: { tag: true } },
    },
  })
  if (!deal || deal.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  // Сквозной номер (W-0007-C-0012-D-0034, см. lib/ids.ts) — ранг компании
  // среди всех компаний, ранг контакта внутри компании, ранг сделки внутри
  // контакта. Считается по счётчикам, не хранится отдельным полем.
  const [company, contact] = await Promise.all([
    db.company.findUnique({ where: { id: deal.companyId }, select: { createdAt: true } }),
    db.contact.findUnique({ where: { id: deal.contactId }, select: { createdAt: true } }),
  ])
  const companySeq = company ? (await db.company.count({ where: { createdAt: { lt: company.createdAt } } })) + 1 : 0
  const contactSeq = contact ? (await db.contact.count({ where: { companyId: deal.companyId, createdAt: { lt: contact.createdAt } } })) + 1 : 0
  const dealSeq = (await db.deal.count({ where: { contactId: deal.contactId, createdAt: { lt: deal.createdAt } } })) + 1
  const paid = await dealPaid(deal.id)

  return Response.json({
    deal: { ...deal, tags: deal.tagLinks.map((l) => l.tag), tagLinks: undefined, code: dealCode(companySeq, contactSeq, dealSeq), paid },
  })
}

// PATCH: обновить сделку — любое подмножество полей, включая смену этапа
// (stageId). Переход в этап с isWon — с побочными эффектами (карточка контакта, счётчики).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const deal = await db.deal.findUnique({ where: { id } })
  if (!deal || deal.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  if (!body) return Response.json({ error: 'invalid_body' }, { status: 400 })

  const data: Record<string, unknown> = {}
  for (const key of EDITABLE_FIELDS) {
    if (key in body) data[key] = body[key]
  }
  if (data.preorderAt) data.preorderAt = new Date(data.preorderAt as string)
  // Сумма сделки — целое число тенге от 0, либо пусто. Минус и дроби не принимаем (возврат — отдельной оплатой).
  if ('budget' in data && data.budget !== null) {
    const b = Number(data.budget)
    if (!Number.isFinite(b) || !Number.isInteger(b) || b < 0 || b > 100_000_000_000) {
      return Response.json({ error: 'invalid_budget', message: 'Сумма сделки — целое число тенге, не меньше нуля' }, { status: 400 })
    }
    data.budget = b
  }
  // Метка времени назначения — только когда ответственный реально сменился,
  // используется для уведомления "вам назначена заявка".
  if ('assigneeId' in data && data.assigneeId !== deal.assigneeId) {
    data.assignedAt = data.assigneeId ? new Date() : null
  }

  let enteringWon = false
  let enteringLost = false
  if (typeof data.stageId === 'string' && data.stageId !== deal.stageId) {
    const targetStage = await db.pipelineStage.findUnique({ where: { id: data.stageId as string } })
    if (!targetStage || targetStage.companyId !== dbUser.companyId) {
      return Response.json({ error: 'invalid_stage' }, { status: 400 })
    }
    // Обязательные поля этапа. Значения из этого же запроса учитываем (менеджер заполнил сумму и сразу переносит).
    const missing = await missingRequirements(id, targetStage, {
      budget: 'budget' in data ? (data.budget as number | null) : undefined,
      assigneeId: 'assigneeId' in data ? (data.assigneeId as string | null) : undefined,
      customValues: Array.isArray(body.customValues) ? body.customValues : undefined,
    })
    if (missing.length) {
      return Response.json({ error: 'requirements', message: `Чтобы перевести сделку в «${targetStage.name}», заполните: ${missing.join(', ')}`, missing }, { status: 400 })
    }
    enteringWon = targetStage.isWon
    enteringLost = targetStage.isLost
    if (enteringWon) data.wonAt = new Date()
    if (enteringLost) data.lostAt = new Date()
    // won/lost — сделка закрыта, чат больше не "активный" для распределения по загруженности
    if (enteringWon || enteringLost) data.chatStatus = 'CLOSED'
    // Новый этап — сбрасываем таймер "сколько сделка в этом этапе" и метку
    // задачи "проверить оплату" (Phase 2 автоматизация), чтобы она могла
    // сработать заново, если сделка снова попадёт в этап со счётом.
    data.stageEnteredAt = new Date()
    data.paymentCheckAt = null
  }

  const updated = await db.deal.update({ where: { id }, data })
  // Этап сменился — отправляем привязанное событие в Meta (lib/capi.ts), уже после ответа.
  if (data.stageId && data.stageId !== deal.stageId) {
    after(() => dispatchStageEvent(id))
    onStageChanged(id)
  }

  if (enteringWon) {
    await db.contact.update({
      where: { id: deal.contactId },
      data: {
        purchaseCount: { increment: 1 },
        loyaltyScore: { increment: 1 },
        lastDealAt: new Date(),
        lastDealBudget: updated.budget ?? undefined,
        reengagementAt: null, // новая покупка — снова можно поставить задачу "напомнить о себе" после 30 дней тишины
      },
    })
  }

  // Значения кастомных полей — body.customValues: [{ fieldId, value }]
  if (Array.isArray(body.customValues)) {
    for (const cv of body.customValues) {
      if (!cv?.fieldId) continue
      await db.dealCustomValue.upsert({
        where: { dealId_fieldId: { dealId: id, fieldId: cv.fieldId } },
        update: { value: cv.value ?? null },
        create: { dealId: id, fieldId: cv.fieldId, value: cv.value ?? null },
      })
    }
  }

  const full = await db.deal.findUnique({ where: { id }, include: { pipelineStage: true, customValues: true, tagLinks: { include: { tag: true } } } })
  return Response.json({ ok: true, deal: full ? { ...full, tags: full.tagLinks.map((l) => l.tag), tagLinks: undefined } : full })
}
