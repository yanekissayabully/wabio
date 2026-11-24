import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { markWaitingClient } from '@/lib/chat-status'
import { afterInboundMessage } from '@/lib/inbound'
import { fetchProfile, igWaId, parseWebhook, verifyWebhookSignature, type IgInbound } from '@/lib/instagram'

export const runtime = 'nodejs'
// AI-продавец отвечает после ответа мессенджеру (after): пауза перед ответом + запрос к AI.
export const maxDuration = 120

// Вебхук Instagram Direct. Отдельный адрес от WhatsApp-вебхука (/api/webhook): у Meta
// это другой объект ("instagram") со своей настройкой, и формат событий другой.

// GET: проверка владения адресом при настройке вебхука в кабинете Meta.
export async function GET(req: NextRequest) {
  const q = new URL(req.url).searchParams
  if (q.get('hub.mode') === 'subscribe' && [process.env.INSTAGRAM_VERIFY_TOKEN, process.env.WABIO_VERIFY_TOKEN].some((t) => !!t && q.get('hub.verify_token') === t)) {
    return new Response(q.get('hub.challenge') ?? '', { status: 200 })
  }
  return new Response('Forbidden', { status: 403 })
}

// POST: события. Подпись обязательна — без неё любой мог бы подсунуть чужой компании
// выдуманную переписку. Всегда отвечаем 200: при ошибке Meta будет повторять 36 часов.
export async function POST(req: NextRequest) {
  const raw = await req.text()
  if (!verifyWebhookSignature(raw, req.headers.get('x-hub-signature-256'))) {
    console.warn('Instagram webhook: invalid or missing signature, ignoring payload')
    return new Response('EVENT_RECEIVED', { status: 200 })
  }

  let payload: any
  try {
    payload = JSON.parse(raw)
  } catch {
    return new Response('EVENT_RECEIVED', { status: 200 })
  }

  // Сырое событие — в общий журнал (как у WhatsApp), чтобы можно было разобрать заново.
  const entries: any[] = payload.entry ?? []
  const logged = await db.webhookEvent.create({ data: { wabaId: entries[0]?.id ?? null, field: 'instagram_messages', payload } })
  try {
    for (const ev of parseWebhook(payload)) await processEvent(ev)
    await db.webhookEvent.update({ where: { id: logged.id }, data: { processedAt: new Date() } })
  } catch (err) {
    console.error('Instagram webhook processing error:', err)
    await db.webhookEvent.update({ where: { id: logged.id }, data: { error: String(err) } })
  }
  return new Response('EVENT_RECEIVED', { status: 200 })
}

const TYPE_BY_ATTACHMENT: Record<string, string> = { image: 'image', video: 'video', audio: 'audio', file: 'document' }

async function processEvent(ev: IgInbound) {
  const account = await db.instagramAccount.findUnique({ where: { igUserId: ev.igUserId } })
  if (!account || account.status === 'DISCONNECTED') return

  // Instagram повторяет доставку — одно сообщение обрабатываем один раз.
  if (await db.message.findUnique({ where: { waMessageId: ev.mid }, select: { id: true } })) return

  const waId = igWaId(ev.peerId)
  const at = new Date(ev.timestampMs)

  let contact = await db.contact.findUnique({ where: { companyId_waId: { companyId: account.companyId, waId } } })
  if (!contact) {
    const profile = ev.echo ? { name: null, username: null } : await fetchProfile(account.accessToken, ev.peerId)
    contact = await db.contact.create({
      data: { companyId: account.companyId, waId, channel: 'INSTAGRAM', name: profile.name ?? profile.username, username: profile.username, lastMessageAt: at },
    })
  } else {
    contact = await db.contact.update({ where: { id: contact.id }, data: { lastMessageAt: at } })
  }

  const first = ev.attachments[0]
  const type = first ? (TYPE_BY_ATTACHMENT[first.type] ?? first.type) : 'text'
  const message = await db.message.create({
    data: {
      companyId: account.companyId,
      instagramAccountId: account.id,
      contactId: contact.id,
      direction: ev.echo ? 'OUTBOUND' : 'INBOUND',
      waMessageId: ev.mid,
      type,
      body: ev.text ?? (first ? `[${first.type}]` : null),
      mediaUrl: first?.url ?? null,
      status: ev.echo ? 'sent' : null,
      createdAt: at,
    },
  })

  // Сообщение с телефона/приложения Instagram (эхо) — чат снова "ждёт клиента".
  if (ev.echo) {
    await markWaitingClient(contact.id)
    return
  }

  await afterInboundMessage({
    companyId: account.companyId,
    contact: { id: contact.id, name: contact.name, username: contact.username },
    message: { id: message.id, type: message.type, body: message.body },
    peerId: ev.peerId,
    accountId: account.id,
    source: 'Instagram',
  })
}
