import { db } from '@/lib/db'
import { runBotAction, type BotActionContext } from '@/lib/bot-actions'
import { matchesKeyword, isOutsideHours, type KeywordConfig, type NoReplyConfig, type OutsideHoursConfig } from '@/lib/triggers'
import type { Flow, FlowRun } from '@prisma/client'

// Движок визуальных цепочек ("бот из нескольких шагов", фаза 2 поверх
// lib/automations-engine.ts). Отличие от плоских правил: шаг "Вопрос"
// приостанавливает выполнение и ждёт следующее сообщение от клиента (может
// прийти через минуту, может через сутки) — поэтому состояние прохождения
// хранится в FlowRun между вызовами движка, а не выполняется целиком за один
// вызов, как в automations-engine.
//
// Формат Flow.nodes — { [nodeId]: FlowNode }, см. комментарий в schema.prisma.
// Один контакт — максимум один активный прогон (ACTIVE/WAITING) одновременно,
// на любую цепочку: не даём двум ботам говорить с клиентом параллельно.

type FlowNodeBase = { next?: string }
type FlowNode =
  | ({ type: 'message'; text: string } & FlowNodeBase)
  | { type: 'question'; text: string; branches: { id: string; keyword: string | null; next?: string }[] }
  | ({ type: 'add_tag'; tagId: string } & FlowNodeBase)
  | ({ type: 'assign'; userId: string } & FlowNodeBase)
  | ({ type: 'create_task'; title: string } & FlowNodeBase)
  | ({ type: 'send_template'; templateId: string } & FlowNodeBase)
  | { type: 'end' }

type FlowMessageContext = BotActionContext & {
  messageId: string
  messageBody: string | null
  isNewContact: boolean
  occurredAt: Date
}

const MAX_STEPS = 25 // страховка от случайного цикла в графе шагов

async function executeChain(run: FlowRun, flow: Flow, startNodeId: string | undefined, ctx: FlowMessageContext) {
  const nodes = (flow.nodes ?? {}) as Record<string, FlowNode>
  let nodeId = startNodeId
  let steps = 0

  while (nodeId && steps < MAX_STEPS) {
    steps++
    const node = nodes[nodeId]
    if (!node || node.type === 'end') { nodeId = undefined; break }

    if (node.type === 'question') {
      try {
        await runBotAction({ type: 'SEND_TEXT', text: node.text }, ctx)
      } catch (err) {
        console.warn('Flow question send failed:', err)
      }
      await db.flowRun.update({
        where: { id: run.id },
        data: { status: 'WAITING', currentNodeId: nodeId, waitingSince: new Date(), lastMessageId: ctx.messageId },
      })
      return
    }

    try {
      if (node.type === 'message') await runBotAction({ type: 'SEND_TEXT', text: node.text }, ctx)
      else if (node.type === 'add_tag') await runBotAction({ type: 'ADD_TAG', tagId: node.tagId }, ctx)
      else if (node.type === 'assign') await runBotAction({ type: 'ASSIGN', userId: node.userId }, ctx)
      else if (node.type === 'create_task') await runBotAction({ type: 'CREATE_TASK', title: node.title }, ctx)
      else if (node.type === 'send_template') await runBotAction({ type: 'SEND_TEMPLATE', templateId: node.templateId }, ctx)
    } catch (err) {
      console.warn(`Flow step ${node.type} failed:`, err)
    }
    nodeId = node.next
  }

  await db.flowRun.update({ where: { id: run.id }, data: { status: 'DONE', currentNodeId: null, lastMessageId: ctx.messageId } })
}

// Продолжает прогон, ждавший ответа на "Вопрос": ищет ветку по ключевому
// слову в ответе клиента, иначе идёт по ветке "иначе" (keyword: null) —
// такая ветка гарантированно есть, UI/API не даёт сохранить вопрос без нее,
// чтобы диалог не завис намертво на неожиданном ответе.
async function continueRun(run: FlowRun & { flow: Flow }, ctx: FlowMessageContext) {
  const nodes = (run.flow.nodes ?? {}) as Record<string, FlowNode>
  const node = run.currentNodeId ? nodes[run.currentNodeId] : undefined
  if (!node || node.type !== 'question') {
    await db.flowRun.update({ where: { id: run.id }, data: { status: 'DONE', currentNodeId: null, lastMessageId: ctx.messageId } })
    return
  }

  const text = (ctx.messageBody ?? '').toLowerCase()
  const matched = node.branches.find((b) => b.keyword && text.includes(b.keyword.toLowerCase()))
  const fallback = node.branches.find((b) => !b.keyword)
  const branch = matched ?? fallback
  if (!branch) {
    await db.flowRun.update({ where: { id: run.id }, data: { status: 'DONE', currentNodeId: null, lastMessageId: ctx.messageId } })
    return
  }
  await executeChain(run, run.flow, branch.next, ctx)
}

// Вызывается из вебхука сразу после создания входящего сообщения — либо
// продолжает прогон, ждущий ответа этого контакта, либо (если такого нет)
// проверяет, не запускает ли это сообщение новую цепочку.
export async function evaluateFlowMessage(ctx: FlowMessageContext) {
  const waitingRun = await db.flowRun.findFirst({ where: { contactId: ctx.contactId, status: 'WAITING' }, include: { flow: true } })
  if (waitingRun) {
    if (waitingRun.lastMessageId === ctx.messageId) return // повторная доставка вебхука — уже обработали
    await continueRun(waitingRun, ctx)
    return
  }

  // Не даём двум цепочкам разговаривать с одним контактом параллельно.
  const activeRun = await db.flowRun.findFirst({ where: { contactId: ctx.contactId, status: 'ACTIVE' } })
  if (activeRun) return

  const flows = await db.flow.findMany({
    where: { companyId: ctx.companyId, enabled: true, triggerType: { in: ['KEYWORD', 'NEW_CONTACT', 'OUTSIDE_HOURS'] } },
  })
  if (flows.length === 0) return

  let timezoneOffsetMinutes: number | null = null
  for (const flow of flows) {
    if (!flow.startNodeId) continue
    let matched = false
    if (flow.triggerType === 'KEYWORD') {
      matched = matchesKeyword((flow.triggerConfig as KeywordConfig) ?? {}, ctx.messageBody)
    } else if (flow.triggerType === 'NEW_CONTACT') {
      matched = ctx.isNewContact
    } else if (flow.triggerType === 'OUTSIDE_HOURS') {
      if (timezoneOffsetMinutes === null) {
        const company = await db.company.findUnique({ where: { id: ctx.companyId }, select: { timezoneOffsetMinutes: true } })
        timezoneOffsetMinutes = company?.timezoneOffsetMinutes ?? 300
      }
      matched = isOutsideHours((flow.triggerConfig as OutsideHoursConfig) ?? {}, ctx.occurredAt, timezoneOffsetMinutes)
    }
    if (!matched) continue

    const run = await db.flowRun.create({
      data: { flowId: flow.id, contactId: ctx.contactId, currentNodeId: flow.startNodeId, status: 'ACTIVE' },
    })
    await executeChain(run, flow, flow.startNodeId, ctx)
    break // одна цепочка за одно входящее сообщение
  }
}

// Симметрично lib/automations-engine.ts runNoReplyAutomations — вызывается из
// /api/notifications/poll, пока у кого-то из компании открыт инбокс.
export async function runNoReplyFlows(companyId: string, now: Date = new Date()) {
  const flows = await db.flow.findMany({ where: { companyId, enabled: true, triggerType: 'NO_REPLY_TIMEOUT' } })
  if (flows.length === 0) return 0

  let fired = 0
  for (const flow of flows) {
    if (!flow.startNodeId) continue
    const afterMinutes = (flow.triggerConfig as NoReplyConfig)?.afterMinutes ?? 30
    const cutoff = new Date(now.getTime() - afterMinutes * 60 * 1000)

    const candidates = await db.contact.findMany({
      // Боты пишут через WhatsApp — Instagram-контакты сюда не берём.
      where: { companyId, channel: 'WHATSAPP', lastMessageAt: { lte: cutoff } },
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
    })

    for (const contact of candidates) {
      const lastMsg = contact.messages[0]
      if (!lastMsg || !lastMsg.whatsappAccountId || lastMsg.direction !== 'INBOUND' || lastMsg.createdAt > cutoff) continue

      const existingRun = await db.flowRun.findFirst({ where: { contactId: contact.id, status: { in: ['ACTIVE', 'WAITING'] } } })
      if (existingRun) continue

      const run = await db.flowRun.create({
        data: { flowId: flow.id, contactId: contact.id, currentNodeId: flow.startNodeId, status: 'ACTIVE' },
      })
      await executeChain(run, flow, flow.startNodeId, {
        companyId,
        contactId: contact.id,
        waId: contact.waId,
        whatsappAccountId: lastMsg.whatsappAccountId,
        messageId: lastMsg.id,
        messageBody: lastMsg.body,
        isNewContact: false,
        occurredAt: lastMsg.createdAt,
      })
      fired++
    }
  }
  return fired
}

// Подстраховка для суточного крона — см. runAllNoReplyAutomations.
export async function runAllNoReplyFlows() {
  const companyIds = await db.flow
    .findMany({ where: { enabled: true, triggerType: 'NO_REPLY_TIMEOUT' }, select: { companyId: true }, distinct: ['companyId'] })
    .then((rows) => rows.map((r) => r.companyId))

  let total = 0
  for (const companyId of companyIds) total += await runNoReplyFlows(companyId)
  return total
}
