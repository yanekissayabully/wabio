import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { markWaitingClient } from '@/lib/chat-status'
import { markDocumentsSent } from '@/lib/document-sent'
import { TG_MAX_TEXT, chatIdFromWaId, sendMessage, tgMessageKey } from '@/lib/telegram'

export const runtime = 'nodejs'

// POST { contactId, text }: ответить Telegram-клиенту от имени бота компании. Окна ответа нет, но
// бот может писать только тому, кто сам начал с ним диалог (иначе Telegram вернёт ошибку).
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const user = await db.user.findUnique({ where: { email: session.user.email } })
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const contactId = typeof body?.contactId === 'string' ? body.contactId : ''
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!contactId || !text) return Response.json({ error: 'missing_fields', message: 'Нужны contactId и text' }, { status: 400 })
  if (text.length > TG_MAX_TEXT) {
    return Response.json({ error: 'text_too_long', message: `Telegram принимает до ${TG_MAX_TEXT} символов в одном сообщении` }, { status: 400 })
  }

  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== user.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (contact.channel !== 'TELEGRAM') return Response.json({ error: 'wrong_channel' }, { status: 400 })

  const last = await db.message.findFirst({ where: { contactId, telegramAccountId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { telegramAccountId: true, telegramConnectionId: true } })
  const account = last?.telegramAccountId ? await db.telegramAccount.findUnique({ where: { id: last.telegramAccountId } }) : null
  if (!account || account.companyId !== user.companyId || account.status !== 'ACTIVE') {
    return Response.json({ error: 'account_not_active', message: 'Telegram-бот отключён — подключите его заново в Настройках' }, { status: 409 })
  }

  const chatId = chatIdFromWaId(contact.waId)
  // Переписка идёт через основной аккаунт (Telegram Business) — отвечаем от его имени.
  const connectionId = last?.telegramConnectionId ?? null
  const sent = await sendMessage(account.accessToken, chatId, text, connectionId)
  if (!sent.ok) {
    console.error('Telegram send failed:', sent.error)
    return Response.json({ error: 'send_failed', message: sent.error }, { status: 400 })
  }

  const message = await db.message.create({
    data: {
      companyId: account.companyId,
      telegramAccountId: account.id,
      telegramConnectionId: connectionId,
      contactId,
      direction: 'OUTBOUND',
      waMessageId: tgMessageKey(account.botId, chatId, sent.messageId),
      type: 'text',
      body: text,
      status: 'sent',
      senderId: user.id,
    },
  })
  await db.contact.update({ where: { id: contactId }, data: { lastMessageAt: new Date() } })
  await markWaitingClient(contactId)
  await markDocumentsSent(account.companyId, contactId, text)
  return Response.json({ ok: true, messageId: message.id })
}
