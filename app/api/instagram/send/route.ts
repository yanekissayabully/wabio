import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { markWaitingClient } from '@/lib/chat-status'
import { markDocumentsSent } from '@/lib/document-sent'
import { IG_WINDOW_MS, igsidFromWaId, sendInstagramText } from '@/lib/instagram'

export const runtime = 'nodejs'

// POST { contactId, text }: ответить Instagram-клиенту. Instagram разрешает писать
// только в течение 24 часов после его последнего сообщения.
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const user = await db.user.findUnique({ where: { email: session.user.email } })
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const contactId = typeof body?.contactId === 'string' ? body.contactId : ''
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!contactId || !text) return Response.json({ error: 'missing_fields', message: 'Нужны contactId и text' }, { status: 400 })
  if (Buffer.byteLength(text, 'utf8') > 1000) {
    return Response.json({ error: 'text_too_long', message: 'Instagram принимает до 1000 байт в одном сообщении' }, { status: 400 })
  }

  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== user.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (contact.channel !== 'INSTAGRAM') return Response.json({ error: 'wrong_channel' }, { status: 400 })

  const lastInbound = await db.message.findFirst({
    where: { contactId, direction: 'INBOUND' },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true, instagramAccountId: true },
  })
  if (!lastInbound || Date.now() - lastInbound.createdAt.getTime() > IG_WINDOW_MS) {
    return Response.json({ error: 'window_closed', message: 'Прошло больше 24 часов с последнего сообщения клиента — Instagram не позволяет писать первым' }, { status: 409 })
  }

  const account = lastInbound.instagramAccountId ? await db.instagramAccount.findUnique({ where: { id: lastInbound.instagramAccountId } }) : null
  if (!account || account.companyId !== user.companyId || account.status !== 'ACTIVE') {
    return Response.json({ error: 'account_not_active', message: 'Instagram-аккаунт отключён или требует переподключения' }, { status: 409 })
  }

  const sent = await sendInstagramText(account, igsidFromWaId(contact.waId), text)
  if (!sent.ok) {
    console.error('Instagram send failed:', sent.error)
    return Response.json({ error: 'send_failed', message: sent.error }, { status: 400 })
  }

  const message = await db.message.create({
    data: {
      companyId: account.companyId,
      instagramAccountId: account.id,
      contactId,
      direction: 'OUTBOUND',
      waMessageId: sent.mid,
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
