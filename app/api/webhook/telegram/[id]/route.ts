import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { afterInboundMessage } from '@/lib/inbound'
import { parseUpdate, tgMessageKey, tgWaId, verifySecret } from '@/lib/telegram'

export const runtime = 'nodejs'

// Вебхук Telegram-бота компании. Адрес содержит id нашей записи бота, а подлинность запроса
// подтверждает секрет в заголовке X-Telegram-Bot-Api-Secret-Token (его мы задали при setWebhook).
// Всегда отвечаем 200: на ошибки Telegram повторяет запрос, а подделки повторять незачем.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ok = () => new Response('ok', { status: 200 })
  const { id } = await params

  const account = await db.telegramAccount.findUnique({ where: { id } })
  if (!account || account.status === 'DISCONNECTED') return ok()
  if (!verifySecret(req.headers.get('x-telegram-bot-api-secret-token'), account.webhookSecret)) {
    console.warn('Telegram webhook: bad secret for account', id)
    return ok()
  }

  const update = await req.json().catch(() => null)
  if (!update) return ok()

  // Сырое событие — в общий журнал, как у WhatsApp и Instagram.
  const logged = await db.webhookEvent.create({ data: { wabaId: account.botId, field: 'telegram_messages', payload: update } })
  try {
    const m = parseUpdate(update)
    if (m) await processMessage(account, m)
    await db.webhookEvent.update({ where: { id: logged.id }, data: { processedAt: new Date() } })
  } catch (err) {
    console.error('Telegram webhook processing error:', err)
    await db.webhookEvent.update({ where: { id: logged.id }, data: { error: String(err) } })
  }
  return ok()
}

async function processMessage(account: { id: string; companyId: string; botId: string }, m: NonNullable<ReturnType<typeof parseUpdate>>) {
  const key = tgMessageKey(account.botId, m.chatId, m.messageId)
  // Telegram повторяет доставку при сбоях — одно сообщение обрабатываем один раз.
  if (await db.message.findUnique({ where: { waMessageId: key }, select: { id: true } })) return

  const waId = tgWaId(m.chatId)
  const at = new Date(m.timestampMs)
  let contact = await db.contact.findUnique({ where: { companyId_waId: { companyId: account.companyId, waId } } })
  if (!contact) {
    contact = await db.contact.create({
      data: { companyId: account.companyId, waId, channel: 'TELEGRAM', name: m.name ?? m.username, username: m.username, lastMessageAt: at },
    })
  } else {
    contact = await db.contact.update({
      where: { id: contact.id },
      data: { lastMessageAt: at, ...(contact.name ? {} : m.name ? { name: m.name } : {}), ...(m.username ? { username: m.username } : {}) },
    })
  }

  const message = await db.message.create({
    data: {
      companyId: account.companyId,
      telegramAccountId: account.id,
      contactId: contact.id,
      direction: 'INBOUND',
      waMessageId: key,
      type: m.type,
      body: m.text,
      mediaId: m.fileId,
      mediaMimeType: m.mime,
      mediaFilename: m.filename,
      isVoiceNote: m.isVoice,
      createdAt: at,
    },
  })

  await afterInboundMessage({
    companyId: account.companyId,
    contact: { id: contact.id, name: contact.name, username: contact.username },
    message: { type: message.type, body: message.body },
    peerId: m.chatId,
    source: 'Telegram',
  })
}
