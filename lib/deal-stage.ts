import { after } from 'next/server'
import { db } from '@/lib/db'
import { dispatchStageEvent } from '@/lib/capi'
import { onStageChanged } from '@/lib/deal-events'
import { missingRequirements } from '@/lib/pipelines'

// Автоматика не может перевести сделку на этап, условия которого не выполнены (например, «оплата полностью»).
export class StageBlockedError extends Error {
  constructor(public stageName: string, public missing: string[]) {
    super(`этап «${stageName}»: не выполнено — ${missing.join(', ')}`)
  }
}

// Что мешает перевести сделку на этап (пусто — можно). Заодно проверяет, что этап той же компании.
export async function stageBlockers(dealId: string, stageId: string) {
  const [deal, stage] = await Promise.all([
    db.deal.findUnique({ where: { id: dealId }, select: { companyId: true, stageId: true } }),
    db.pipelineStage.findUnique({ where: { id: stageId } }),
  ])
  if (!deal || !stage || stage.companyId !== deal.companyId || deal.stageId === stageId) return null
  const missing = await missingRequirements(dealId, stage)
  return missing.length ? { stage, missing } : null
}

// Смена этапа сделки автоматикой (правила, подпись документа, оплата) — с теми же последствиями, что и при ручном
// переносе в /api/deals/[id]: время входа в этап, отметка выигрыша/проигрыша, закрытие чата и событие в Meta CAPI.
export async function moveDealToStage(dealId: string, stageId: string, opts: { depth?: number } = {}) {
  const deal = await db.deal.findUnique({ where: { id: dealId }, select: { id: true, companyId: true, stageId: true, contactId: true, budget: true } })
  if (!deal || deal.stageId === stageId) return false
  const stage = await db.pipelineStage.findUnique({ where: { id: stageId } })
  if (!stage || stage.companyId !== deal.companyId) throw new Error('этап не найден')
  const missing = await missingRequirements(dealId, stage)
  if (missing.length) {
    await db.dealNote.create({ data: { dealId, text: `⛔ Автоматика не перевела сделку в «${stage.name}»: не выполнено — ${missing.join(', ')}` } })
    throw new StageBlockedError(stage.name, missing)
  }
  const now = new Date()
  await db.deal.update({
    where: { id: dealId },
    data: {
      stageId,
      stageEnteredAt: now,
      paymentCheckAt: null,
      ...(stage.isWon ? { wonAt: now, chatStatus: 'CLOSED' as const } : {}),
      ...(stage.isLost ? { lostAt: now, chatStatus: 'CLOSED' as const } : {}),
    },
  })
  if (stage.isWon) {
    await db.contact.update({
      where: { id: deal.contactId },
      data: { purchaseCount: { increment: 1 }, loyaltyScore: { increment: 1 }, lastDealAt: now, lastDealBudget: deal.budget ?? undefined, reengagementAt: null },
    })
  }
  const send = () => dispatchStageEvent(dealId)
  try {
    after(send)
  } catch {
    void send() // вне запроса (cron, тест) after() недоступен
  }
  onStageChanged(dealId, opts.depth ?? 0)
  return true
}
