import { db } from '@/lib/db'
import { sendWhatsAppMessage } from '@/lib/whatsapp'
import { markWaitingClient } from '@/lib/chat-status'
import { decryptToken } from '@/lib/token-crypto'
import { moveDealToStage } from '@/lib/deal-stage'
import { sendTextToContact } from '@/lib/channel-send'
import { sendPushToUsers } from '@/lib/push'
import { postAutomationWebhook } from '@/lib/automation-webhook'

// Действия, которые умеет выполнять и плоское правило (lib/automations-engine.ts),
// и шаг визуальной цепочки (lib/flows-engine.ts) — вынесены сюда, чтобы не
// дублировать отправку через Graph API/работу с тегами-задачами в двух местах.
export type BotAction =
  | { type: 'SEND_TEXT'; text: string }
  | { type: 'SEND_TEMPLATE'; templateId: string }
  | { type: 'ADD_TAG'; tagId: string }
  | { type: 'ASSIGN'; userId: string }
  | { type: 'CREATE_TASK'; title: string }
  | { type: 'MOVE_STAGE'; stageId: string }
  | { type: 'REMOVE_TAG'; tagId: string }
  | { type: 'NOTIFY'; text: string }
  | { type: 'WEBHOOK'; url: string }

export type BotActionContext = {
  companyId: string
  contactId: string
  waId: string
  // Номер, на который клиент реально написал — действия должны отвечать
  // ИМЕННО с него. Компания может подключить несколько номеров: если ответить
  // с другого, у него с этим клиентом никогда не было открытого 24-часового
  // окна — Meta отклонит отправку с ошибкой 131047 ("прошло больше 24 часов"),
  // хотя по факту клиент только что написал (баг, найденный вживую 08.09.2026).
  whatsappAccountId: string
  // Сколько раз подряд автоматизации уже двигали сделку (защита от петель, lib/deal-events.ts).
  depth?: number
  // Что произошло (для webhook): ключ события или id сообщения.
  messageId?: string
}

export async function runBotAction(action: BotAction, ctx: BotActionContext) {
  switch (action.type) {
    case 'SEND_TEXT': {
      // Telegram и Instagram — в их канал; WhatsApp — с номера, на который написал клиент (как раньше).
      const contact = await db.contact.findUnique({ where: { id: ctx.contactId }, select: { channel: true } })
      if (contact && contact.channel !== 'WHATSAPP') {
        const r = await sendTextToContact({ companyId: ctx.companyId, contactId: ctx.contactId, text: action.text, automated: true })
        if (!r.ok) throw new Error(r.error)
        break
      }
      const account = await db.whatsAppAccount.findUnique({ where: { id: ctx.whatsappAccountId } })
      if (!account || account.status !== 'ACTIVE') throw new Error('номер, на который написал клиент, недоступен')
      const result = await sendWhatsAppMessage(account, ctx.waId, { type: 'text', text: action.text })
      if (!result.ok) throw new Error((result.error as any)?.message || 'отправка не удалась')
      await db.message.create({
        data: {
          companyId: ctx.companyId,
          whatsappAccountId: account.id,
          contactId: ctx.contactId,
          direction: 'OUTBOUND',
          waMessageId: result.waMessageId,
          type: 'text',
          body: action.text,
          status: 'sent',
          automated: true,
        },
      })
      await db.contact.update({ where: { id: ctx.contactId }, data: { lastMessageAt: new Date() } })
      await markWaitingClient(ctx.contactId)
      break
    }
    case 'SEND_TEMPLATE': {
      const template = await db.template.findUnique({ where: { id: action.templateId }, include: { whatsappAccount: true } })
      if (!template || template.companyId !== ctx.companyId) throw new Error('шаблон не найден')
      if (template.status !== 'APPROVED') throw new Error('шаблон ещё не одобрен Meta')
      // include-запрос — расширение lib/db.ts расшифровывает токен только при
      // прямом db.whatsAppAccount.*, вложенную связь нужно расшифровать явно.
      if (template.whatsappAccount.accessToken) template.whatsappAccount.accessToken = decryptToken(template.whatsappAccount.accessToken)
      // Шаблон привязан к своему номеру — если клиент написал на ДРУГОЙ
      // подключённый номер компании, слать с номера шаблона нельзя (тот номер
      // с этим клиентом мог вообще не переписываться).
      if (template.whatsappAccountId !== ctx.whatsappAccountId) throw new Error('шаблон привязан к другому подключённому номеру, не к тому, куда написал клиент')
      const result = await sendWhatsAppMessage(template.whatsappAccount, ctx.waId, {
        type: 'template',
        name: template.name,
        language: template.language,
      })
      if (!result.ok) throw new Error((result.error as any)?.message || 'отправка не удалась')
      await db.message.create({
        data: {
          companyId: ctx.companyId,
          whatsappAccountId: template.whatsappAccountId,
          contactId: ctx.contactId,
          direction: 'OUTBOUND',
          waMessageId: result.waMessageId,
          type: 'template',
          body: template.body,
          status: 'sent',
          automated: true,
        },
      })
      await db.contact.update({ where: { id: ctx.contactId }, data: { lastMessageAt: new Date() } })
      await markWaitingClient(ctx.contactId)
      break
    }
    case 'ADD_TAG': {
      await db.contactTag.upsert({
        where: { contactId_tagId: { contactId: ctx.contactId, tagId: action.tagId } },
        update: {},
        create: { contactId: ctx.contactId, tagId: action.tagId },
      })
      break
    }
    case 'ASSIGN': {
      const openDeal = await db.deal.findFirst({
        where: { contactId: ctx.contactId, pipelineStage: { isWon: false, isLost: false } },
        orderBy: { createdAt: 'desc' },
      })
      if (openDeal) {
        await db.deal.update({ where: { id: openDeal.id }, data: { assigneeId: action.userId, assignedAt: new Date() } })
      }
      break
    }
    case 'MOVE_STAGE': {
      // Последняя сделка клиента (в т.ч. только что закрытая не трогается: берём открытую, если есть).
      const deal =
        (await db.deal.findFirst({ where: { contactId: ctx.contactId, pipelineStage: { isWon: false, isLost: false } }, orderBy: { createdAt: 'desc' } })) ??
        (await db.deal.findFirst({ where: { contactId: ctx.contactId }, orderBy: { createdAt: 'desc' } }))
      if (!deal) throw new Error('у клиента нет сделки')
      if (deal.companyId !== ctx.companyId) throw new Error('сделка другой компании')
      await moveDealToStage(deal.id, action.stageId, { depth: (ctx.depth ?? 0) + 1 })
      break
    }
    case 'REMOVE_TAG': {
      await db.contactTag.deleteMany({ where: { contactId: ctx.contactId, tagId: action.tagId } })
      break
    }
    case 'NOTIFY': {
      // Ответственному по сделке (нет — владельцу и админам): пуш в приложение и заметка в сделке.
      const deal = await db.deal.findFirst({ where: { contactId: ctx.contactId }, orderBy: { createdAt: 'desc' }, include: { contact: { select: { name: true, waId: true } } } })
      const userIds = deal?.assigneeId
        ? [deal.assigneeId]
        : (await db.user.findMany({ where: { companyId: ctx.companyId, role: { in: ['OWNER', 'ADMIN'] } }, select: { id: true } })).map((u) => u.id)
      if (deal) await db.dealNote.create({ data: { dealId: deal.id, text: `🔔 ${action.text}` } })
      await sendPushToUsers(userIds, { title: deal?.contact.name || deal?.title || 'Wabio', body: action.text.slice(0, 180), data: { contactId: ctx.contactId } })
      break
    }
    case 'WEBHOOK': {
      await postAutomationWebhook(action.url, ctx)
      break
    }
    case 'CREATE_TASK': {
      const openDeal = await db.deal.findFirst({
        where: { contactId: ctx.contactId, pipelineStage: { isWon: false, isLost: false } },
        orderBy: { createdAt: 'desc' },
      })
      await db.task.create({
        data: {
          companyId: ctx.companyId,
          dealId: openDeal?.id,
          assigneeId: openDeal?.assigneeId ?? null,
          title: action.title,
          dueAt: new Date(),
        },
      })
      break
    }
  }
}
