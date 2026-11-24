import { after } from 'next/server'
import { db } from '@/lib/db'
import { dispatchStageEvent } from '@/lib/capi'
import { onStageChanged } from '@/lib/deal-events'

// Смена этапа сделки автоматикой (правила, подпись документа, оплата) — с теми же последствиями, что и при ручном
// переносе в /api/deals/[id]: время входа в этап, отметка выигрыша/проигрыша, закрытие чата и событие в Meta CAPI.
export async function moveDealToStage(dealId: string, stageId: string, opts: { depth?: number } = {}) {
  const deal = await db.deal.findUnique({ where: { id: dealId }, select: { id: true, companyId: true, stageId: true, contactId: true, budget: true } })
  if (!deal || deal.stageId === stageId) return false
  const stage = await db.pipelineStage.findUnique({ where: { id: stageId } })
  if (!stage || stage.companyId !== deal.companyId) throw new Error('этап не найден')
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
