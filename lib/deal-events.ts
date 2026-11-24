import { after } from 'next/server'
import { db } from '@/lib/db'

// События сделки для автоматизаций: создана, сменила этап, выиграна, проиграна. Срабатывают после ответа (after),
// чтобы не задерживать запрос. depth — сколько раз подряд автоматизации двигали сделку сами (правило A переводит
// в этап X, правило «при входе в X» переводит дальше…): после MAX_DEPTH цепочка останавливается, без бесконечных петель.

export const MAX_DEPTH = 3

function deferred(fn: () => Promise<unknown>) {
  const run = () => fn().catch((e) => console.error('deal event automations failed:', e))
  try {
    after(run)
  } catch {
    void run() // вне запроса (cron, тест)
  }
}

async function dealInfo(dealId: string) {
  return db.deal.findUnique({ where: { id: dealId }, select: { id: true, companyId: true, contactId: true, stageId: true, stageEnteredAt: true, pipelineStage: { select: { pipelineId: true, isWon: true, isLost: true } } } })
}

export function onDealCreated(dealId: string, depth = 0) {
  deferred(async () => {
    const deal = await dealInfo(dealId)
    if (!deal) return
    const { evaluateEventTriggers } = await import('@/lib/automations-engine')
    await evaluateEventTriggers({ companyId: deal.companyId, contactId: deal.contactId, triggerType: 'DEAL_CREATED', eventKey: `created:${deal.id}`, pipelineId: deal.pipelineStage.pipelineId, stageId: deal.stageId, depth })
  })
}

export function onStageChanged(dealId: string, depth = 0) {
  if (depth > MAX_DEPTH) return
  deferred(async () => {
    const deal = await dealInfo(dealId)
    if (!deal) return
    const { evaluateEventTriggers } = await import('@/lib/automations-engine')
    // Ключ включает момент входа в этап: вернулась на этап позже — правило сработает снова.
    const key = `${deal.id}:${deal.stageId}:${deal.stageEnteredAt.getTime()}`
    const base = { companyId: deal.companyId, contactId: deal.contactId, pipelineId: deal.pipelineStage.pipelineId, stageId: deal.stageId, depth }
    await evaluateEventTriggers({ ...base, triggerType: 'STAGE_CHANGED', eventKey: `stage:${key}` })
    if (deal.pipelineStage.isWon) await evaluateEventTriggers({ ...base, triggerType: 'DEAL_WON', eventKey: `won:${key}` })
    if (deal.pipelineStage.isLost) await evaluateEventTriggers({ ...base, triggerType: 'DEAL_LOST', eventKey: `lost:${key}` })
  })
}
