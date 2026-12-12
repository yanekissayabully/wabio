import { db } from '@/lib/db'
import { runBotAction, type BotAction, type BotActionContext } from '@/lib/bot-actions'
import { matchesKeyword, isOutsideHours, type KeywordConfig, type NoReplyConfig, type OutsideHoursConfig } from '@/lib/triggers'
import type { Automation } from '@prisma/client'
import { stageBlockers } from '@/lib/deal-stage'

// Движок пользовательских автоматизаций ("ботов"): триггер → действия.
// V1 — плоские правила без ветвлений. Визуальный конструктор цепочек из
// нескольких шагов — фаза 2, отдельная таблица Flow (lib/flows-engine.ts),
// переиспользует те же действия через lib/bot-actions.ts.
//
// Все триггеры в V1 срабатывают ОТ конкретного входящего сообщения (webhook
// либо периодическая проверка на его основе) — то есть ответ всегда попадает
// в 24-часовое окно бесплатной переписки, поэтому SEND_TEXT (свободный текст)
// безопасен без проверки шаблона.
//
// Дедупликация — через уникальный индекс (automationId, messageId) в
// AutomationRun: если правило уже отработало на это сообщение, повторный
// вызов run() тихо не делает ничего (ловим P2002).

export type AutomationAction = BotAction

type TriggerContext = BotActionContext & {
  messageId: string
  messageBody: string | null
  isNewContact: boolean
  occurredAt: Date
}

// Выполняет действия одного правила и логирует срабатывание. Возвращает
// false, если правило уже отработало на это сообщение раньше (дедуп) —
// вызывающему коду ничего дополнительно делать не нужно.
async function fire(automation: Automation, ctx: TriggerContext): Promise<boolean> {
  let runId: string
  try {
    const run = await db.automationRun.create({
      data: { automationId: automation.id, contactId: ctx.contactId, messageId: ctx.messageId },
    })
    runId = run.id
  } catch (err: any) {
    if (err?.code === 'P2002') return false // уже сработало на это сообщение
    throw err
  }

  const errors: string[] = []
  try {
    const actions = Array.isArray(automation.actions) ? (automation.actions as unknown as AutomationAction[]) : []
    // Правило переводит сделку на этап, условия которого не выполнены (например, «оплата полностью», а чека ещё нет
    // или он на меньшую сумму) — не выполняем правило целиком: иначе клиенту уйдёт «Получили оплату», а сделка
    // окажется в «Оплачен» без денег.
    const blocked = await moveBlockers(actions, ctx)
    if (blocked) {
      errors.push(blocked)
      return true
    }
    for (const action of actions) {
      try {
        await runBotAction(action, ctx)
      } catch (err) {
        errors.push(`${action.type}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  } finally {
    await db.automationRun.update({
      where: { id: runId },
      data: { ok: errors.length === 0, detail: errors.length ? errors.join('; ') : null },
    })
  }
  return true
}

async function moveBlockers(actions: AutomationAction[], ctx: TriggerContext) {
  const moves = actions.filter((a): a is Extract<AutomationAction, { type: 'MOVE_STAGE' }> => a.type === 'MOVE_STAGE')
  if (!moves.length) return null
  const deal =
    (await db.deal.findFirst({ where: { contactId: ctx.contactId, pipelineStage: { isWon: false, isLost: false } }, orderBy: { createdAt: 'desc' }, select: { id: true } })) ??
    (await db.deal.findFirst({ where: { contactId: ctx.contactId }, orderBy: { createdAt: 'desc' }, select: { id: true } }))
  if (!deal) return null
  for (const m of moves) {
    const b = await stageBlockers(deal.id, m.stageId)
    if (b) {
      const why = `правило не выполнено: этап «${b.stage.name}» требует — ${b.missing.join(', ')}`
      await db.dealNote.create({ data: { dealId: deal.id, text: `⛔ Автоматизация не сработала, ${why}` } })
      return why
    }
  }
  return null
}

// Вызывается из вебхука сразу после того, как создано новое входящее
// сообщение — проверяет KEYWORD/NEW_CONTACT/OUTSIDE_HOURS.
export async function evaluateMessageTriggers(ctx: TriggerContext) {
  const automations = await db.automation.findMany({
    where: {
      companyId: ctx.companyId,
      enabled: true,
      triggerType: { in: ['KEYWORD', 'NEW_CONTACT', 'OUTSIDE_HOURS'] },
    },
    orderBy: { order: 'asc' },
  })
  if (automations.length === 0) return

  let timezoneOffsetMinutes: number | null = null

  for (const automation of automations) {
    let matched = false
    if (automation.triggerType === 'KEYWORD') {
      matched = matchesKeyword((automation.triggerConfig as KeywordConfig) ?? {}, ctx.messageBody)
    } else if (automation.triggerType === 'NEW_CONTACT') {
      matched = ctx.isNewContact
    } else if (automation.triggerType === 'OUTSIDE_HOURS') {
      if (timezoneOffsetMinutes === null) {
        const company = await db.company.findUnique({ where: { id: ctx.companyId }, select: { timezoneOffsetMinutes: true } })
        timezoneOffsetMinutes = company?.timezoneOffsetMinutes ?? 300
      }
      matched = isOutsideHours((automation.triggerConfig as OutsideHoursConfig) ?? {}, ctx.occurredAt, timezoneOffsetMinutes)
    }
    if (matched) await fire(automation, ctx)
  }
}

// Вызывается из /api/notifications/poll (пока у кого-то из компании открыт
// инбокс) — проверяет NO_REPLY_TIMEOUT для конкретной компании. Раз в сутки
// то же самое дополнительно подстраховывает cron (см. app/api/cron/automation),
// на случай если инбокс никто не открывал.
export async function runNoReplyAutomations(companyId: string, now: Date = new Date()) {
  const automations = await db.automation.findMany({
    where: { companyId, enabled: true, triggerType: { in: ['NO_REPLY_TIMEOUT', 'CLIENT_SILENT'] } },
  })
  if (automations.length === 0) return 0

  let fired = 0
  for (const automation of automations) {
    const afterMinutes = (automation.triggerConfig as NoReplyConfig)?.afterMinutes ?? 30
    const cutoff = new Date(now.getTime() - afterMinutes * 60 * 1000)

    const candidates = await db.contact.findMany({
      // Боты и автоответы отправляют через WhatsApp — Instagram-контакты (channel INSTAGRAM) сюда не берём.
      where: { companyId, channel: 'WHATSAPP', lastMessageAt: { lte: cutoff } },
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
    })

    // CLIENT_SILENT: последнее сообщение наше и клиент молчит. Берём только тишину не старше 3 суток сверх порога —
    // иначе новое правило разом «напомнило» бы всем старым забытым чатам.
    const silent = automation.triggerType === 'CLIENT_SILENT'
    const oldest = new Date(cutoff.getTime() - 3 * 86_400_000)

    for (const contact of candidates) {
      const lastMsg = contact.messages[0]
      if (!lastMsg || !lastMsg.whatsappAccountId || lastMsg.createdAt > cutoff) continue
      if (silent ? lastMsg.direction !== 'OUTBOUND' || lastMsg.createdAt < oldest : lastMsg.direction !== 'INBOUND') continue
      if (silent) {
        // Закрытым сделкам не напоминаем.
        const deal = await db.deal.findFirst({ where: { contactId: contact.id }, orderBy: { createdAt: 'desc' }, select: { pipelineStage: { select: { isWon: true, isLost: true } } } })
        if (deal && (deal.pipelineStage.isWon || deal.pipelineStage.isLost)) continue
      }
      const didFire = await fire(automation, {
        companyId,
        contactId: contact.id,
        waId: contact.waId,
        messageId: lastMsg.id,
        messageBody: lastMsg.body,
        isNewContact: false,
        occurredAt: lastMsg.createdAt,
        whatsappAccountId: lastMsg.whatsappAccountId,
      })
      if (didFire) fired++
    }
  }
  return fired
}

// Подстраховка для суточного крона (app/api/cron/automation) — на случай,
// если у компании никто не открывал инбокс и /api/notifications/poll не
// перепроверял NO_REPLY_TIMEOUT. Раз в сутки достаточно точности в сутки.
export async function runAllNoReplyAutomations() {
  const companyIds = await db.automation
    .findMany({ where: { enabled: true, triggerType: { in: ['NO_REPLY_TIMEOUT', 'CLIENT_SILENT'] } }, select: { companyId: true }, distinct: ['companyId'] })
    .then((rows) => rows.map((r) => r.companyId))

  let total = 0
  for (const companyId of companyIds) total += await runNoReplyAutomations(companyId)
  return total
}

export type EventTrigger = 'DOCUMENT_SIGNED' | 'PAYMENT_RECEIVED' | 'PAYMENT_FULL' | 'DEAL_CREATED' | 'STAGE_CHANGED' | 'DEAL_WON' | 'DEAL_LOST' | 'DEAL_STUCK'
type EventConfig = { docTypes?: string[]; pipelineIds?: string[]; stageIds?: string[]; days?: number }

// Контекст действий для события вне переписки: отвечаем с номера WhatsApp, на который клиент писал последним;
// для Telegram и Instagram текст уходит в их канал (lib/channel-send.ts).
async function eventContext(companyId: string, contactId: string, eventKey: string, depth: number) {
  const contact = await db.contact.findUnique({ where: { id: contactId }, select: { waId: true, companyId: true } })
  if (!contact || contact.companyId !== companyId) return null
  const lastWa = await db.message.findFirst({ where: { contactId, whatsappAccountId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { whatsappAccountId: true } })
  return { companyId, contactId, waId: contact.waId, whatsappAccountId: lastWa?.whatsappAccountId ?? '', messageId: eventKey, messageBody: null, isNewContact: false, occurredAt: new Date(), depth }
}

// Подходит ли событие под условия правила (пустой список — «любой»).
function matchesEvent(triggerType: EventTrigger, cfg: EventConfig, ev: { docType?: string; pipelineId?: string; stageId?: string }) {
  const any = (list: string[] | undefined, value: string | undefined) => !list?.length || (!!value && list.includes(value))
  if (triggerType === 'DOCUMENT_SIGNED') return any(cfg.docTypes, ev.docType)
  if (triggerType === 'STAGE_CHANGED') return any(cfg.stageIds, ev.stageId)
  if (triggerType === 'DEAL_CREATED' || triggerType === 'DEAL_WON' || triggerType === 'DEAL_LOST') return any(cfg.pipelineIds, ev.pipelineId)
  return true
}

// События вне переписки: документ подписан, оплата подтверждена, сделка создана / сменила этап / выиграна / проиграна.
// eventKey («doc:<id>», «pay:<id>», «stage:<сделка>:<этап>:<время входа>») — защита от повторного срабатывания
// (тот же уникальный индекс AutomationRun, что и для сообщений).
export async function evaluateEventTriggers(opts: {
  companyId: string
  contactId: string
  triggerType: EventTrigger
  eventKey: string
  docType?: string
  pipelineId?: string
  stageId?: string
  depth?: number
}) {
  const automations = await db.automation.findMany({
    where: { companyId: opts.companyId, enabled: true, triggerType: opts.triggerType },
    orderBy: { order: 'asc' },
  })
  if (automations.length === 0) return 0
  const ctx = await eventContext(opts.companyId, opts.contactId, opts.eventKey, opts.depth ?? 0)
  if (!ctx) return 0
  let fired = 0
  for (const automation of automations) {
    if (!matchesEvent(opts.triggerType, (automation.triggerConfig as EventConfig) ?? {}, opts)) continue
    if (await fire(automation, ctx)) fired++
  }
  return fired
}

// «Сделка стоит на этапе N дней»: проверяется вместе с «нет ответа» (опрос инбокса и суточный cron).
// Срабатывает один раз за пребывание сделки на этапе (ключ — момент входа в этап).
export async function runStuckAutomations(companyId: string, now: Date = new Date()) {
  const automations = await db.automation.findMany({ where: { companyId, enabled: true, triggerType: 'DEAL_STUCK' } })
  let fired = 0
  for (const automation of automations) {
    const cfg = (automation.triggerConfig as EventConfig) ?? {}
    const days = Math.min(365, Math.max(1, Math.round(Number(cfg.days) || 3)))
    const deals = await db.deal.findMany({
      where: {
        companyId,
        isWorkingChat: false,
        stageEnteredAt: { lte: new Date(now.getTime() - days * 86_400_000) },
        pipelineStage: { isWon: false, isLost: false },
        ...(cfg.stageIds?.length ? { stageId: { in: cfg.stageIds } } : {}),
      },
      select: { id: true, contactId: true, stageId: true, stageEnteredAt: true },
      take: 200,
    })
    for (const deal of deals) {
      const ctx = await eventContext(companyId, deal.contactId, `stuck:${deal.id}:${deal.stageId}:${deal.stageEnteredAt.getTime()}`, 0)
      if (ctx && (await fire(automation, ctx))) fired++
    }
  }
  return fired
}

export async function runAllStuckAutomations() {
  const companyIds = await db.automation
    .findMany({ where: { enabled: true, triggerType: 'DEAL_STUCK' }, select: { companyId: true }, distinct: ['companyId'] })
    .then((rows) => rows.map((r) => r.companyId))
  let total = 0
  for (const companyId of companyIds) total += await runStuckAutomations(companyId)
  return total
}
