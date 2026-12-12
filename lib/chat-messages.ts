import { db } from '@/lib/db'

// Постраничная загрузка переписки. Раньше страница инбокса при КАЖДОМ обновлении (а оно идёт при
// каждом новом сообщении) читала все сообщения всех контактов компании — при тысячах сообщений
// в сутки это быстро превращалось в тормоза и нагрузку на базу. Теперь:
//  - в списке чатов — только последнее сообщение каждого контакта (lastMessageIds);
//  - у открытого чата — последние INITIAL_MESSAGES, более ранние подгружаются по кнопке.
export const INITIAL_MESSAGES = 150
export const OLDER_PAGE = 100

const senderSelect = { select: { id: true, name: true, email: true } } as const

type MessageRow = {
  id: string
  direction: string
  body: string | null
  type: string
  status: string | null
  error: string | null
  mediaId: string | null
  mediaMimeType: string | null
  mediaFilename: string | null
  isVoiceNote: boolean
  transcript: string | null
  aiGenerated: boolean
  automated?: boolean
  createdAt: Date
  sender: { id: string; name: string | null; email: string } | null
  replyToWaId?: string | null
}

export type ReplyPreview = { id: string; direction: string; type: string; body: string | null; mediaId: string | null }

export function serializeMessage(m: MessageRow, replies?: Map<string, ReplyPreview>) {
  return {
    id: m.id,
    direction: m.direction,
    body: m.body,
    type: m.type,
    status: m.status,
    error: m.error,
    mediaId: m.mediaId,
    mediaMimeType: m.mediaMimeType,
    mediaFilename: m.mediaFilename,
    isVoiceNote: m.isVoiceNote,
    transcript: m.transcript,
    automated: !!m.automated,
    createdAt: m.createdAt.toISOString(),
    senderName: m.aiGenerated ? '🤖 AI-продавец' : m.sender?.name || m.sender?.email || null,
    replyTo: m.replyToWaId ? replies?.get(m.replyToWaId) ?? null : null,
  }
}

// Сообщения, на которые ответил клиент, одним запросом (для превью-цитаты над ответом).
export async function replyPreviews(contactId: string, rows: { replyToWaId?: string | null }[]) {
  const ids = [...new Set(rows.map((r) => r.replyToWaId).filter((x): x is string => !!x))]
  if (!ids.length) return new Map<string, ReplyPreview>()
  const found = await db.message.findMany({ where: { contactId, waMessageId: { in: ids } }, select: { id: true, waMessageId: true, direction: true, type: true, body: true, mediaId: true } })
  return new Map(found.map((f) => [f.waMessageId!, { id: f.id, direction: f.direction, type: f.type, body: f.body?.slice(0, 160) ?? null, mediaId: f.mediaId }]))
}

// Последнее сообщение каждого контакта компании одним запросом (LATERAL по индексу contactId+createdAt).
export async function lastMessagesByContact(companyId: string) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT m.id
    FROM "Contact" c
    JOIN LATERAL (
      SELECT id FROM "Message" WHERE "contactId" = c.id ORDER BY "createdAt" DESC LIMIT 1
    ) m ON true
    WHERE c."companyId" = ${companyId}
  `
  if (rows.length === 0) return new Map<string, MessageRow & { contactId: string; whatsappAccountId: string | null }>()
  const msgs = await db.message.findMany({ where: { id: { in: rows.map((r) => r.id) } }, include: { sender: senderSelect } })
  return new Map(msgs.map((m) => [m.contactId, m]))
}

// Последние `limit` сообщений чата (по возрастанию времени) и признак, что есть более ранние.
// before — загрузить сообщения старше этой даты (подгрузка вверх).
export async function messagePage(contactId: string, limit: number, before?: Date) {
  const rows = await db.message.findMany({
    where: { contactId, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    include: { sender: senderSelect },
  })
  const hasMore = rows.length > limit
  const page = rows.slice(0, limit).reverse()
  const replies = await replyPreviews(contactId, page)
  return { messages: page.map((m) => serializeMessage(m, replies)), hasMore }
}

// Для AI: «(в ответ на фото «Букет Нежность, 25 000 ₸»)» — чтобы AI не гадал, о каком фото или сообщении речь.
// Фото без подписи нумеруем по порядку среди фото в переписке, как их видит менеджер.
type HintRow = { waMessageId: string | null; type: string; body: string | null; direction: string }
export function replyHint(m: { replyToWaId?: string | null }, list: HintRow[]) {
  if (!m.replyToWaId) return ''
  const target = list.find((x) => x.waMessageId === m.replyToWaId)
  if (!target) return ' (в ответ на более раннее сообщение)'
  const photoNo = list.filter((x) => x.type === 'image').indexOf(target) + 1
  const what =
    target.type === 'image'
      ? target.body ? `фото «${target.body.slice(0, 80)}»` : `фото №${photoNo} (без подписи)`
      : `«${(target.body ?? `[${target.type}]`).slice(0, 80)}»`
  return ` (в ответ на ${target.direction === 'OUTBOUND' ? 'сообщение менеджера' : 'своё сообщение'}: ${what})`
}
