import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireMobileUser } from '@/lib/auth/bearer'
import { markWaitingClient } from '@/lib/chat-status'

export const runtime = 'nodejs'

const GRAPH_VERSION = 'v21.0'
const PAGE_SIZE = 50

async function loadContact(contactId: string, companyId: string) {
  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== companyId) return null
  return contact
}

// С какого номера слать в этот чат: тот же, что в последнем сообщении (клиент
// уже общается именно с ним). Для совсем нового чата — единственный
// подключённый номер компании; если их несколько, однозначно выбрать нельзя
// (выбор номера на мобильном пока не сделан).
async function resolveAccountId(contactId: string, companyId: string): Promise<string | null> {
  const last = await db.message.findFirst({ where: { contactId }, orderBy: { createdAt: 'desc' }, select: { whatsappAccountId: true } })
  if (last?.whatsappAccountId) return last.whatsappAccountId
  const accounts = await db.whatsAppAccount.findMany({ where: { companyId }, select: { id: true } })
  return accounts.length === 1 ? accounts[0].id : null
}

// GET: последние сообщения чата (без постраничной подгрузки вглубь — пока
// хватает последних 50, добавим курсор, когда понадобится история дальше).
export async function GET(req: NextRequest, { params }: { params: Promise<{ contactId: string }> }) {
  const dbUser = await requireMobileUser(req)
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { contactId } = await params
  const contact = await loadContact(contactId, dbUser.companyId)
  if (!contact) return Response.json({ error: 'not_found' }, { status: 404 })

  const messages = await db.message.findMany({
    where: { contactId },
    orderBy: { createdAt: 'desc' },
    take: PAGE_SIZE,
    select: {
      id: true, direction: true, type: true, body: true, status: true,
      mediaId: true, mediaMimeType: true, createdAt: true,
      sender: { select: { name: true, email: true } },
    },
  })

  return Response.json({
    contact: { id: contact.id, name: contact.name, waId: contact.waId },
    whatsappAccountId: await resolveAccountId(contactId, dbUser.companyId),
    messages: messages.reverse(),
  })
}

// POST: отправить текстовое сообщение этому контакту. Номер, с которого
// отправляем, берём из последнего сообщения в чате (тот же номер, что
// клиент уже видит у себя) — если чат совсем новый, берём единственный
// подключённый номер компании; если их несколько — отдаём ошибку и просим
// выбрать на вебе (на мобильном выбор номера пока не сделан).
export async function POST(req: NextRequest, { params }: { params: Promise<{ contactId: string }> }) {
  const dbUser = await requireMobileUser(req)
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { contactId } = await params
  const contact = await loadContact(contactId, dbUser.companyId)
  if (!contact) return Response.json({ error: 'not_found' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text) return Response.json({ error: 'missing_text' }, { status: 400 })

  const accountId = await resolveAccountId(contactId, dbUser.companyId)
  if (!accountId) {
    return Response.json({ error: 'ambiguous_account', message: 'Выберите номер в веб-версии для первого сообщения в этом чате' }, { status: 409 })
  }

  const account = await db.whatsAppAccount.findUnique({ where: { id: accountId } })
  if (!account || !account.accessToken || account.companyId !== dbUser.companyId) {
    return Response.json({ error: 'account_not_found' }, { status: 404 })
  }

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${account.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${account.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: contact.waId, type: 'text', text: { body: text } }),
  })
  const json = await res.json()
  if (!res.ok) return Response.json({ error: 'send_failed', details: json }, { status: 400 })

  const message = await db.message.create({
    data: {
      companyId: dbUser.companyId,
      whatsappAccountId: account.id,
      contactId: contact.id,
      direction: 'OUTBOUND',
      waMessageId: json.messages?.[0]?.id,
      type: 'text',
      body: text,
      status: 'sent',
      senderId: dbUser.id,
    },
  })
  await db.contact.update({ where: { id: contact.id }, data: { lastMessageAt: new Date() } })
  await markWaitingClient(contact.id)

  return Response.json({ ok: true, messageId: message.id })
}
