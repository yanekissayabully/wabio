import { db } from '@/lib/db'
import { countAwaitingReply } from '@/lib/awaiting-reply'

// Push-уведомления мобильного приложения через сервис Expo
// (https://docs.expo.dev/push-notifications/sending-notifications/).
// Сам Expo дальше доставляет через APNs/FCM — своих ключей Apple/Google на
// нашей стороне для отправки не нужно, они заводятся один раз при сборке приложения.
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'
const MAX_PER_REQUEST = 100 // лимит Expo на один запрос

type Push = { title: string; body: string; data?: Record<string, unknown> }

// badgeByUser — число на иконке приложения для каждого получателя (у каждого своё).
export async function sendPushToUsers(userIds: string[], push: Push, badgeByUser?: Map<string, number>) {
  if (userIds.length === 0) return
  const tokens = await db.pushToken.findMany({ where: { userId: { in: userIds } }, select: { token: true, userId: true } })

  for (let i = 0; i < tokens.length; i += MAX_PER_REQUEST) {
    const chunk = tokens.slice(i, i + MAX_PER_REQUEST)
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(chunk.map((t) => ({ to: t.token, title: push.title, body: push.body, data: push.data, sound: 'default', badge: badgeByUser?.get(t.userId) }))),
      signal: AbortSignal.timeout(8000),
    })
    const json = await res.json().catch(() => null)

    // Ответ — по одному "билету" на сообщение, в том же порядке. Если телефон
    // удалил приложение, Expo пишет DeviceNotRegistered — такой токен больше
    // не нужен, иначе будем слать в пустоту каждый раз.
    const dead: string[] = []
    const tickets: { status: string; details?: { error?: string } }[] = Array.isArray(json?.data) ? json.data : []
    tickets.forEach((ticket, idx) => {
      if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') dead.push(chunk[idx].token)
    })
    if (dead.length > 0) await db.pushToken.deleteMany({ where: { token: { in: dead } } })
  }
}

const MEDIA_LABELS: Record<string, string> = {
  image: '📷 Фото',
  video: '🎥 Видео',
  audio: '🎤 Голосовое',
  document: '📄 Файл',
  sticker: 'Стикер',
}

// Кому показывать новое входящее: владелец и админы — все чаты, агент — только
// свои и ещё не разобранные (то же правило видимости, что в инбоксе и /api/deals).
export async function notifyInboundMessage(opts: {
  companyId: string
  contactId: string
  contactName: string | null
  waId: string
  type: string
  body: string | null
}) {
  const users = await db.user.findMany({
    where: { companyId: opts.companyId, pushTokens: { some: {} } },
    select: { id: true, role: true },
  })
  if (users.length === 0) return

  const openDeal = await db.deal.findFirst({
    where: { contactId: opts.contactId, pipelineStage: { isWon: false, isLost: false } },
    orderBy: { updatedAt: 'desc' },
    select: { assigneeId: true },
  })
  const recipientUsers = users.filter((u) => u.role !== 'AGENT' || !openDeal?.assigneeId || openDeal.assigneeId === u.id)
  const recipients = recipientUsers.map((u) => u.id)

  // Входящее уже записано в базу, так что счётчик включает и его. Ошибка
  // подсчёта не должна отменять само уведомление — просто без значка.
  const badgeByUser = new Map<string, number>()
  await Promise.all(
    recipientUsers.map(async (u) => {
      try {
        badgeByUser.set(u.id, await countAwaitingReply({ id: u.id, companyId: opts.companyId, role: u.role }))
      } catch (e) {
        console.error('badge count failed:', e)
      }
    }),
  )

  const text = opts.type === 'text' ? (opts.body ?? '') : `${MEDIA_LABELS[opts.type] ?? 'Сообщение'}${opts.body ? ` ${opts.body}` : ''}`
  await sendPushToUsers(recipients, {
    title: opts.contactName || `+${opts.waId}`,
    body: text.length > 140 ? `${text.slice(0, 137)}…` : text,
    // Сайт открывает нужный чат по ?chat=<id контакта> (см. components/inbox-view.tsx)
    data: { contactId: opts.contactId, path: `/inbox?chat=${opts.contactId}` },
  }, badgeByUser)
}
