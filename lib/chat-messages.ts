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
  createdAt: Date
  sender: { id: string; name: string | null; email: string } | null
}

export function serializeMessage(m: MessageRow) {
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
    createdAt: m.createdAt.toISOString(),
    senderName: m.aiGenerated ? '🤖 AI-продавец' : m.sender?.name || m.sender?.email || null,
  }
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
  return { messages: page.map(serializeMessage), hasMore }
}
