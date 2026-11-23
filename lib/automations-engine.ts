import { db } from '@/lib/db'
import { runBotAction, type BotAction, type BotActionContext } from '@/lib/bot-actions'
import { matchesKeyword, isOutsideHours, type KeywordConfig, type NoReplyConfig, type OutsideHoursConfig } from '@/lib/triggers'
import type { Automation } from '@prisma/client'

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

// События вне переписки: подпись документа и подтверждённая оплата. eventKey («doc:<id>», «pay:<id>») — защита от
// повторного срабатывания (тот же уникальный индекс AutomationRun, что и для сообщений). Отвечаем с номера WhatsApp,
// на который клиент писал последним; если клиент из Telegram/Instagram, отправка текста не сработает, остальное — да.
export async function evaluateEventTriggers(opts: {
  companyId: string
  contactId: string
  triggerType: 'DOCUMENT_SIGNED' | 'PAYMENT_RECEIVED'
  eventKey: string
  docType?: string
}) {
  const automations = await db.automation.findMany({
    where: { companyId: opts.companyId, enabled: true, triggerType: opts.triggerType },
    orderBy: { order: 'asc' },
  })
  if (automations.length === 0) return 0
  const contact = await db.contact.findUnique({ where: { id: opts.contactId }, select: { waId: true, companyId: true } })
  if (!contact || contact.companyId !== opts.companyId) return 0
  const lastWa = await db.message.findFirst({ where: { contactId: opts.contactId, whatsappAccountId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { whatsappAccountId: true } })
  let fired = 0
  for (const automation of automations) {
    const docTypes = ((automation.triggerConfig as { docTypes?: string[] }) ?? {}).docTypes ?? []
    if (opts.triggerType === 'DOCUMENT_SIGNED' && docTypes.length && (!opts.docType || !docTypes.includes(opts.docType))) continue
    const ok = await fire(automation, {
      companyId: opts.companyId,
      contactId: opts.contactId,
      waId: contact.waId,
      whatsappAccountId: lastWa?.whatsappAccountId ?? '',
      messageId: opts.eventKey,
      messageBody: null,
      isNewContact: false,
      occurredAt: new Date(),
    })
    if (ok) fired++
  }
  return fired
}
