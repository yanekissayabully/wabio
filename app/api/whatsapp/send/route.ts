import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { markWaitingClient } from '@/lib/chat-status'
import { markDocumentsSent } from '@/lib/document-sent'

export const runtime = 'nodejs'

const GRAPH_VERSION = 'v21.0'

// POST: отправка сообщения от имени подключённого номера клиента.
// Токен доступа берём из базы (сохранён при подключении через Embedded Signup) —
// клиенту/фронту не нужно ничего знать про Meta API, только whatsappAccountId.
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) {
    return Response.json({ error: 'no_company' }, { status: 400 })
  }

  const body = await req.json().catch(() => null)
  const { whatsappAccountId, to, text } = body ?? {}

  if (!whatsappAccountId || !to || !text) {
    return Response.json({ error: 'missing_fields', message: 'Нужны whatsappAccountId, to, text' }, { status: 400 })
  }

  const account = await db.whatsAppAccount.findUnique({ where: { id: whatsappAccountId } })
  if (!account || !account.accessToken) {
    return Response.json({ error: 'account_not_found' }, { status: 404 })
  }
  if (account.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden', message: 'Этот номер принадлежит другой компании' }, { status: 403 })
  }

  const waId = String(to).replace(/[^0-9]/g, '')

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${account.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${account.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: waId, type: 'text', text: { body: text } }),
  })
  const json = await res.json()
  if (!res.ok) {
    console.error('Send message failed:', json)
    return Response.json({ error: 'send_failed', details: json }, { status: 400 })
  }

  const waMessageId: string | undefined = json.messages?.[0]?.id

  const contact = await db.contact.upsert({
    where: { companyId_waId: { companyId: account.companyId, waId } },
    update: { lastMessageAt: new Date() },
    create: { companyId: account.companyId, waId, lastMessageAt: new Date() },
  })

  const message = await db.message.create({
    data: {
      companyId: account.companyId,
      whatsappAccountId: account.id,
      contactId: contact.id,
      direction: 'OUTBOUND',
      waMessageId,
      type: 'text',
      body: text,
      status: 'sent',
      senderId: dbUser.id,
    },
  })
  await markWaitingClient(contact.id)
  await markDocumentsSent(account.companyId, contact.id, text)

  return Response.json({ ok: true, messageId: message.id, waMessageId })
}
