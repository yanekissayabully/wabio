import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { sendWhatsAppMessage, MediaKind } from '@/lib/whatsapp'
import { markWaitingClient } from '@/lib/chat-status'
import { decryptToken } from '@/lib/token-crypto'

export const runtime = 'nodejs'

const MEDIA_KINDS = new Set(['image', 'video', 'audio', 'document'])

// POST: переслать сообщение (текст или медиа) в другие чаты той же компании.
// Для медиа переиспользуем существующий media_id — не перезагружаем файл заново.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const source = await db.message.findUnique({ where: { id }, include: { whatsappAccount: true } })
  if (!source || source.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })
  // Пересылка работает только для WhatsApp-сообщений (медиа переиспользуется по media_id Meta).
  if (!source.whatsappAccount) return Response.json({ error: 'unsupported_channel', message: 'Пересылка Instagram-сообщений пока не поддерживается' }, { status: 400 })
  if (source.whatsappAccount.accessToken) source.whatsappAccount.accessToken = decryptToken(source.whatsappAccount.accessToken)

  const body = await req.json().catch(() => null)
  const contactIds: string[] = Array.isArray(body?.contactIds) ? body.contactIds : []
  if (contactIds.length === 0) return Response.json({ error: 'missing_contactIds' }, { status: 400 })

  // Только WhatsApp-контакты: на Instagram-контакт (id вида ig_...) отсюда ничего не отправляем.
  const contacts = await db.contact.findMany({ where: { id: { in: contactIds }, companyId: dbUser.companyId, channel: 'WHATSAPP' } })

  const results: { contactId: string; ok: boolean }[] = []
  for (const contact of contacts) {
    const result = await sendWhatsAppMessage(
      source.whatsappAccount,
      contact.waId,
      MEDIA_KINDS.has(source.type) && source.mediaId
        ? { type: source.type as MediaKind, mediaId: source.mediaId, caption: source.body ?? undefined, filename: source.mediaFilename ?? undefined }
        : { type: 'text', text: source.body ?? '' },
    )
    if (result.ok) {
      await db.message.create({
        data: {
          companyId: dbUser.companyId,
          whatsappAccountId: source.whatsappAccountId,
          contactId: contact.id,
          direction: 'OUTBOUND',
          waMessageId: result.waMessageId,
          type: source.type,
          body: source.body,
          status: 'sent',
          mediaId: source.mediaId,
          mediaMimeType: source.mediaMimeType,
          mediaFilename: source.mediaFilename,
          forwardedFromId: source.id,
          senderId: dbUser.id,
        },
      })
      await db.contact.update({ where: { id: contact.id }, data: { lastMessageAt: new Date() } })
      await markWaitingClient(contact.id)
    }
    results.push({ contactId: contact.id, ok: result.ok })
  }

  const sent = results.filter((r) => r.ok).length
  return Response.json({ ok: true, sent, failed: results.length - sent })
}
