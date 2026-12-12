import { db } from '@/lib/db'

// Несколько воронок (продажи, производство, сервис). Правила:
//  • у компании всегда есть основная воронка (isDefault) — в неё попадают заявки, если не сказано иначе;
//  • воронка может «забрать» заявки с конкретных номеров и аккаунтов (Pipeline.sources);
//  • в каждой воронке есть хотя бы один этап «успех» и один «провал».

const STARTER_STAGES = [
  { name: 'Новая заявка', order: 100 },
  { name: 'В работе', order: 200 },
  { name: 'Успешно', order: 300, isWon: true },
  { name: 'Отказ', order: 400, isLost: true },
]

export async function defaultPipeline(companyId: string) {
  const found = (await db.pipeline.findFirst({ where: { companyId, isDefault: true } })) ?? (await db.pipeline.findFirst({ where: { companyId }, orderBy: { order: 'asc' } }))
  if (found) {
    if (!found.isDefault) await db.pipeline.update({ where: { id: found.id }, data: { isDefault: true } })
    return found
  }
  return db.pipeline.create({ data: { companyId, name: 'Продажи', isDefault: true, order: 100 } })
}

// Первый рабочий этап для новой сделки: воронка, привязанная к номеру или аккаунту, куда написал клиент, иначе основная.
export async function firstStageFor(companyId: string, sourceId?: string | null) {
  const routed = sourceId ? await db.pipeline.findFirst({ where: { companyId, sources: { has: sourceId } }, orderBy: { order: 'asc' } }) : null
  const pipeline = routed ?? (await defaultPipeline(companyId))
  return (
    (await db.pipelineStage.findFirst({ where: { pipelineId: pipeline.id, isWon: false, isLost: false }, orderBy: { order: 'asc' } })) ??
    // в выбранной воронке нет рабочих этапов — берём любой рабочий этап компании, чтобы заявка не потерялась
    db.pipelineStage.findFirst({ where: { companyId, isWon: false, isLost: false }, orderBy: { order: 'asc' } })
  )
}

export async function createPipeline(companyId: string, name: string) {
  const last = await db.pipeline.findFirst({ where: { companyId }, orderBy: { order: 'desc' } })
  const pipeline = await db.pipeline.create({ data: { companyId, name: name.trim().slice(0, 60), order: (last?.order ?? 0) + 100 } })
  await db.pipelineStage.createMany({ data: STARTER_STAGES.map((s) => ({ ...s, companyId, pipelineId: pipeline.id })) })
  return pipeline
}

// Что не заполнено для перехода на этап (обязательные поля этапа). Пусто — можно переводить.
export const REQUIREMENT_LABELS: Record<string, string> = { budget: 'сумма сделки', assignee: 'ответственный', contactName: 'имя клиента', paidInFull: 'оплата полностью' }
export const REQUIREMENT_KEYS = ['budget', 'assignee', 'contactName', 'paidInFull']

// Оплачено по сделке: подтверждённые оплаты минус возвраты (чеки «ждёт проверки» не считаются).
export async function dealPaid(dealId: string) {
  const rows = await db.payment.groupBy({ by: ['kind'], where: { dealId, status: 'CONFIRMED' }, _sum: { amount: true } })
  const sum = (k: string) => rows.find((r) => r.kind === k)?._sum.amount ?? 0
  return sum('PAYMENT') - sum('REFUND')
}

// Строка про оплаты для AI (сводка, черновик, AI-продавец): только факты из модуля оплат, чтобы AI не писал
// «оплата получена», когда пришёл чек на часть суммы или чек ещё не проверен.
export async function paymentLineForAi(dealId: string, budget: number | null) {
  const [paid, pending] = await Promise.all([
    dealPaid(dealId),
    db.payment.aggregate({ where: { dealId, status: 'PENDING', kind: 'PAYMENT' }, _sum: { amount: true }, _count: true }),
  ])
  const parts = [`подтверждено оплат: ${kzt(paid)}`]
  if (budget) parts.push(paid >= budget ? 'сделка оплачена полностью' : `не оплачено: ${kzt(budget - paid)}`)
  if (pending._count) parts.push(`чеков ждут проверки менеджером: ${pending._count} на ${kzt(pending._sum.amount ?? 0)} (это ещё НЕ оплата)`)
  return `Оплаты по сделке: ${parts.join('; ')}.`
}

const kzt = (n: number) => `${n.toLocaleString('ru-RU').replace(/ /g, ' ')} ₸`

type Overrides = { budget?: number | null; assigneeId?: string | null; customValues?: { fieldId?: string; value?: string | null }[] }

export async function missingRequirements(dealId: string, stage: { requiredFields: string[] }, over: Overrides = {}) {
  if (!stage.requiredFields.length) return []
  const deal = await db.deal.findUnique({ where: { id: dealId }, include: { contact: { select: { name: true } }, customValues: true } })
  if (!deal) return []
  const fieldIds = stage.requiredFields.filter((f) => f.startsWith('field:')).map((f) => f.slice(6))
  const fields = fieldIds.length ? await db.dealCustomField.findMany({ where: { id: { in: fieldIds } }, select: { id: true, name: true } }) : []
  const budget = over.budget !== undefined ? over.budget : deal.budget
  const assigneeId = over.assigneeId !== undefined ? over.assigneeId : deal.assigneeId
  const valueOf = (fieldId: string) => {
    const fromRequest = over.customValues?.find((v) => v?.fieldId === fieldId)
    return fromRequest ? fromRequest.value ?? '' : deal.customValues.find((v) => v.fieldId === fieldId)?.value ?? ''
  }
  const missing: string[] = []
  for (const req of stage.requiredFields) {
    if (req === 'budget' && !budget) missing.push(REQUIREMENT_LABELS.budget)
    else if (req === 'assignee' && !assigneeId) missing.push(REQUIREMENT_LABELS.assignee)
    else if (req === 'contactName' && !deal.contact.name?.trim()) missing.push(REQUIREMENT_LABELS.contactName)
    else if (req === 'paidInFull') {
      const paid = await dealPaid(dealId)
      if (!budget) missing.push(`${REQUIREMENT_LABELS.paidInFull} (не указана сумма сделки)`)
      else if (paid < budget) missing.push(`${REQUIREMENT_LABELS.paidInFull} (оплачено ${kzt(paid)} из ${kzt(budget)}, не хватает ${kzt(budget - paid)})`)
    }
    else if (req.startsWith('field:')) {
      const id = req.slice(6)
      const field = fields.find((f) => f.id === id)
      if (field && !String(valueOf(id)).trim()) missing.push(field.name)
    }
  }
  return missing
}
