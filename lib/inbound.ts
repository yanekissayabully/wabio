import { after } from 'next/server'
import { signByMessage } from '@/lib/documents'
import { processInboundReceipt } from '@/lib/payments'
import { db } from '@/lib/db'
import { notifyInboundMessage } from '@/lib/push'
import { pickAssignee } from '@/lib/distribution'
import { scheduleAgentReply } from '@/lib/ai-agent'
import { firstStageFor } from '@/lib/pipelines'
import { onDealCreated } from '@/lib/deal-events'

// Общая часть обработки входящего сообщения из каналов без телефона (Instagram, Telegram):
// пуш сотрудникам и автосоздание сделки по правилу компании (Company.dealAutoCreateMode),
// то же, что делает WhatsApp-вебхук. Вызывается после того, как контакт и сообщение сохранены.
export async function afterInboundMessage(opts: {
  companyId: string
  contact: { id: string; name: string | null; username: string | null }
  message: { id: string; type: string; body: string | null }
  peerId: string // id собеседника в канале (для подписи, когда нет имени)
  accountId?: string // аккаунт Instagram или бот Telegram, куда написал клиент (выбор воронки)
  source: 'Instagram' | 'Telegram'
}) {
  const { companyId, contact, source } = opts

  // Подпись документа фразой с кодом из чата клиента (lib/documents.ts). Ошибка не должна ломать приём вебхука.
  await signByMessage({ companyId, contactId: contact.id, body: opts.message.body, messageId: opts.message.id, channel: source, peer: contact.username ? `@${contact.username}` : opts.peerId }).catch((e) =>
    console.error('signByMessage failed:', e),
  )
  // PDF может быть чеком Kaspi (lib/payments.ts) — разбираем в фоне.
  if (opts.message.type === 'document') {
    const check = () => processInboundReceipt(companyId, opts.message.id).catch((e) => console.error('kaspi receipt check failed:', e))
    try {
      after(check)
    } catch {
      void check()
    }
  }
  const label = contact.name || (contact.username ? `@${contact.username}` : source)

  // Пуш в мобильное приложение. Ошибка не должна ломать приём вебхука.
  const push = () =>
    notifyInboundMessage({
      companyId,
      contactId: contact.id,
      contactName: label,
      waId: opts.peerId,
      type: opts.message.type,
      body: opts.message.body,
    }).catch((e) => console.error('push notify failed:', e))
  try {
    after(push)
  } catch {
    void push()
  }

  const company = await db.company.findUnique({ where: { id: companyId }, select: { dealAutoCreateMode: true } })
  const mode = company?.dealAutoCreateMode ?? 'ONLY_IF_NO_OPEN'
  const openDeal =
    mode !== 'ALWAYS'
      ? await db.deal.findFirst({ where: { contactId: contact.id, pipelineStage: { isWon: false, isLost: false } } })
      : null
  const shouldCreate =
    mode === 'ALWAYS' ? true : mode === 'NEVER_IF_ANY' ? (await db.deal.count({ where: { contactId: contact.id } })) === 0 : !openDeal

  if (shouldCreate) {
    const firstStage = await firstStageFor(companyId, opts.accountId)
    if (firstStage) {
      const assigneeId = await pickAssignee(companyId)
      const created = await db.deal.create({
        data: {
          companyId,
          contactId: contact.id,
          title: contact.name || (contact.username ? `@${contact.username}` : `${source} ${opts.peerId.slice(-4)}`),
          stageId: firstStage.id,
          assigneeId,
          assignedAt: assigneeId ? new Date() : null,
          source,
          channel: source,
        },
      })
      onDealCreated(created.id)
    }
  } else if (openDeal) {
    // Клиент написал сам — чат снова "в работе".
    await db.deal.update({ where: { id: openDeal.id }, data: { chatStatus: 'IN_PROGRESS' } })
  }

  // AI-продавец ответит сам, если включён для этого канала и по расписанию (lib/ai-agent.ts).
  scheduleAgentReply(companyId, contact.id, opts.message.id)
}
