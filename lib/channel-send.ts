import { db } from '@/lib/db'
import { sendWhatsAppMessage } from '@/lib/whatsapp'
import { TG_MAX_TEXT, chatIdFromWaId, sendMessage as sendTelegram, tgMessageKey } from '@/lib/telegram'
import { IG_WINDOW_MS, igsidFromWaId, sendInstagramText } from '@/lib/instagram'
import { markWaitingClient } from '@/lib/chat-status'
import { markDocumentsSent } from '@/lib/document-sent'

// Отправить текст клиенту в его канал (WhatsApp, Telegram или Instagram) — с того номера/бота/аккаунта,
// куда он писал последним. Используется AI-продавцом; сотрудники отправляют через свои маршруты /api/*/send.
// Длинный текст режем по абзацам под лимит канала (Instagram — 1000 байт, Telegram — 4096 символов).

type SendResult = { ok: true; messageIds: string[] } | { ok: false; error: string }

function split(text: string, fits: (s: string) => boolean): string[] {
  if (fits(text)) return [text]
  const parts: string[] = []
  let cur = ''
  for (const piece of text.split(/(?<=\n\n)|(?<=[.!?…]\s)/)) {
    if (cur && !fits(cur + piece)) {
      parts.push(cur.trim())
      cur = ''
    }
    cur += piece
    while (!fits(cur)) {
      // Кусок без точек и абзацев длиннее лимита — режем по символам.
      let n = cur.length
      while (n > 1 && !fits(cur.slice(0, n))) n = Math.floor(n * 0.9)
      parts.push(cur.slice(0, n))
      cur = cur.slice(n)
    }
  }
  if (cur.trim()) parts.push(cur.trim())
  return parts.filter(Boolean)
}

export async function sendTextToContact(opts: { companyId: string; contactId: string; text: string; aiGenerated?: boolean; automated?: boolean; senderId?: string | null }): Promise<SendResult> {
  const text = opts.text.trim()
  if (!text) return { ok: false, error: 'пустой текст' }
  const contact = await db.contact.findUnique({ where: { id: opts.contactId } })
  if (!contact || contact.companyId !== opts.companyId) return { ok: false, error: 'контакт не найден' }

  const ids: string[] = []
  const save = async (data: { whatsappAccountId?: string; telegramAccountId?: string; telegramConnectionId?: string | null; instagramAccountId?: string; waMessageId?: string | null; body: string }) => {
    const m = await db.message.create({
      data: {
        companyId: opts.companyId,
        contactId: contact.id,
        direction: 'OUTBOUND',
        type: 'text',
        status: 'sent',
        aiGenerated: !!opts.aiGenerated,
        automated: !!opts.automated,
        senderId: opts.senderId ?? null,
        ...data,
        waMessageId: data.waMessageId ?? undefined,
      },
    })
    ids.push(m.id)
  }

  if (contact.channel === 'TELEGRAM') {
    const last = await db.message.findFirst({ where: { contactId: contact.id, telegramAccountId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { telegramAccountId: true, telegramConnectionId: true } })
    const account = last?.telegramAccountId ? await db.telegramAccount.findUnique({ where: { id: last.telegramAccountId } }) : null
    if (!account || account.companyId !== opts.companyId || account.status !== 'ACTIVE') return { ok: false, error: 'Telegram-бот отключён' }
    const chatId = chatIdFromWaId(contact.waId)
    for (const part of split(text, (s) => s.length <= TG_MAX_TEXT)) {
      const sent = await sendTelegram(account.accessToken, chatId, part, last?.telegramConnectionId ?? null)
      if (!sent.ok) return ids.length ? { ok: true, messageIds: ids } : { ok: false, error: String(sent.error) }
      await save({ telegramAccountId: account.id, telegramConnectionId: last?.telegramConnectionId ?? null, waMessageId: tgMessageKey(account.botId, chatId, sent.messageId), body: part })
    }
  } else if (contact.channel === 'INSTAGRAM') {
    const lastInbound = await db.message.findFirst({ where: { contactId: contact.id, direction: 'INBOUND' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true, instagramAccountId: true } })
    if (!lastInbound || Date.now() - lastInbound.createdAt.getTime() > IG_WINDOW_MS) return { ok: false, error: 'прошло больше 24 часов — Instagram не даёт писать первым' }
    const account = lastInbound.instagramAccountId ? await db.instagramAccount.findUnique({ where: { id: lastInbound.instagramAccountId } }) : null
    if (!account || account.companyId !== opts.companyId || account.status !== 'ACTIVE') return { ok: false, error: 'Instagram-аккаунт отключён' }
    for (const part of split(text, (s) => Buffer.byteLength(s, 'utf8') <= 1000)) {
      const sent = await sendInstagramText(account, igsidFromWaId(contact.waId), part)
      if (!sent.ok) return ids.length ? { ok: true, messageIds: ids } : { ok: false, error: String(sent.error) }
      await save({ instagramAccountId: account.id, waMessageId: sent.mid ?? null, body: part })
    }
  } else {
    // WhatsApp: номер, на который клиент писал последним (ответ с другого номера Meta отклонит — нет открытого окна).
    const last = await db.message.findFirst({ where: { contactId: contact.id, direction: 'INBOUND', whatsappAccountId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { whatsappAccountId: true } })
    const account = last?.whatsappAccountId ? await db.whatsAppAccount.findUnique({ where: { id: last.whatsappAccountId } }) : null
    if (!account || account.companyId !== opts.companyId || account.status !== 'ACTIVE') return { ok: false, error: 'номер WhatsApp недоступен' }
    for (const part of split(text, (s) => s.length <= 4000)) {
      const sent = await sendWhatsAppMessage(account, contact.waId, { type: 'text', text: part })
      if (!sent.ok) return ids.length ? { ok: true, messageIds: ids } : { ok: false, error: (sent.error as { message?: string })?.message || 'отправка не удалась' }
      await save({ whatsappAccountId: account.id, waMessageId: sent.waMessageId, body: part })
    }
  }

  await db.contact.update({ where: { id: contact.id }, data: { lastMessageAt: new Date() } })
  await markWaitingClient(contact.id)
  await markDocumentsSent(opts.companyId, contact.id, text)
  return { ok: true, messageIds: ids }
}
