import type { User } from '@prisma/client'
import { db } from '@/lib/db'
import { companyCode, contactCode } from '@/lib/ids'
import { INITIAL_MESSAGES, messagePage, serializeMessage } from '@/lib/chat-messages'

// Список чатов порциями. Раньше страница инбокса при каждом открытии чата и каждом новом сообщении собирала ВСЕ
// контакты компании (у крупных клиентов — около 10 тысяч) с последним сообщением и тегами, отправляла их в браузер,
// а браузер рисовал все строки — отсюда «лаги». Теперь: последние CHAT_PAGE чатов по времени сообщения, плюс
// закреплённые, чаты из папок и открытый чат; остальное — кнопкой «Загрузить ещё» (/api/chats/list) и через поиск.

export const CHAT_PAGE = 250

const senderSelect = { select: { id: true, name: true, email: true } } as const

type Viewer = Pick<User, 'id' | 'companyId' | 'role'>

// Сквозной номер контакта (C-0012) — порядок создания внутри компании; считаем в базе только для нужных контактов.
export async function contactRanks(companyId: string, ids: string[]) {
  if (!ids.length) return new Map<string, number>()
  const rows = await db.$queryRaw<{ id: string; rn: bigint }[]>`
    SELECT id, rn FROM (
      SELECT id, ROW_NUMBER() OVER (ORDER BY "createdAt" ASC, id ASC) AS rn FROM "Contact" WHERE "companyId" = ${companyId}
    ) t WHERE id = ANY(${ids}::text[])
  `
  return new Map(rows.map((r) => [r.id, Number(r.rn)]))
}

// Последнее сообщение у каждого из контактов — одним запросом (LATERAL по индексу contactId+createdAt).
async function lastMessages(ids: string[]) {
  if (!ids.length) return new Map<string, Awaited<ReturnType<typeof fetchMessages>>[number]>()
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT m.id FROM unnest(${ids}::text[]) AS c(id)
    JOIN LATERAL (SELECT id FROM "Message" WHERE "contactId" = c.id ORDER BY "createdAt" DESC LIMIT 1) m ON true
  `
  const msgs = await fetchMessages(rows.map((r) => r.id))
  return new Map(msgs.map((m) => [m.contactId, m]))
}
const fetchMessages = (ids: string[]) => db.message.findMany({ where: { id: { in: ids } }, include: { sender: senderSelect } })

// Порядковый номер компании (для кодов чатов) почти не меняется, а считается двумя запросами на каждую загрузку строк
// чатов — держим в памяти экземпляра функции на час.
const seqCache = new Map<string, { seq: number; at: number }>()
export async function companySeq(companyId: string) {
  const hit = seqCache.get(companyId)
  if (hit && Date.now() - hit.at < 3_600_000) return hit.seq
  const company = await db.company.findUnique({ where: { id: companyId }, select: { createdAt: true } })
  const seq = (await db.company.count({ where: { createdAt: { lt: company?.createdAt ?? new Date() } } })) + 1
  seqCache.set(companyId, { seq, at: Date.now() })
  return seq
}

// Строки списка чатов для набора контактов (порядок сохраняется). selectedId — у этого чата сразу вся свежая история.
export async function chatRows(viewer: Viewer, contactIds: string[], opts: { selectedId?: string | null; fallbackWhatsappAccountId?: string; seq?: number } = {}) {
  if (!contactIds.length) return []
  const companyId = viewer.companyId
  const [contacts, last, openDeals, pins, ranks, seq] = await Promise.all([
    db.contact.findMany({ where: { companyId, id: { in: contactIds } }, include: { tagLinks: { include: { tag: true } } } }),
    lastMessages(contactIds),
    db.deal.findMany({
      where: { companyId, contactId: { in: contactIds }, pipelineStage: { isWon: false, isLost: false } },
      orderBy: { updatedAt: 'desc' },
      include: { assignee: { select: { id: true, name: true, email: true } } },
    }),
    db.chatPin.findMany({ where: { userId: viewer.id, contactId: { in: contactIds } }, select: { contactId: true } }),
    contactRanks(companyId, contactIds),
    opts.seq ? Promise.resolve(opts.seq) : companySeq(companyId),
  ])
  const dealByContact = new Map<string, (typeof openDeals)[number]>()
  for (const d of openDeals) if (!dealByContact.has(d.contactId)) dealByContact.set(d.contactId, d)
  const pinned = new Set(pins.map((p) => p.contactId))
  const byId = new Map(contacts.map((c) => [c.id, c]))
  const selectedPage = opts.selectedId && byId.has(opts.selectedId) ? await messagePage(opts.selectedId, INITIAL_MESSAGES) : null

  const rows = []
  for (const id of contactIds) {
    const contact = byId.get(id)
    if (!contact) continue
    const deal = dealByContact.get(id)
    // Агент видит только свои и ещё не разобранные диалоги.
    if (viewer.role === 'AGENT' && deal?.assigneeId && deal.assigneeId !== viewer.id) continue
    const lastMsg = last.get(id)
    const isSelected = id === opts.selectedId && !!selectedPage
    rows.push({
      id: contact.id,
      waId: contact.waId,
      channel: contact.channel,
      username: contact.username,
      name: contact.name,
      code: contactCode(seq, ranks.get(id) ?? 0),
      lastMessageAt: contact.lastMessageAt?.toISOString() ?? null,
      whatsappAccountId: lastMsg?.whatsappAccountId ?? opts.fallbackWhatsappAccountId ?? '',
      dealId: deal?.id ?? null,
      dealIsWorkingChat: deal?.isWorkingChat ?? false,
      chatStatus: deal?.chatStatus ?? null,
      assigneeId: deal?.assigneeId ?? null,
      assigneeName: deal?.assignee?.name || deal?.assignee?.email || null,
      pinned: pinned.has(id),
      tags: contact.tagLinks.map((l) => l.tag),
      messages: isSelected ? selectedPage!.messages : lastMsg ? [serializeMessage(lastMsg)] : [],
      messagesLoaded: isSelected,
      hasOlderMessages: isSelected ? selectedPage!.hasMore : false,
    })
  }
  return rows
}

export type ChatRow = Awaited<ReturnType<typeof chatRows>>[number]

// Порция чатов по времени последнего сообщения (offset — сколько уже загружено).
export async function chatPage(viewer: Viewer, offset: number, limit = CHAT_PAGE) {
  // Только контакты с перепиской: импортированные/созданные вручную без сообщений не вытесняют живые чаты.
  // Их находит поиск, а открытый, закреплённый или лежащий в папке чат добавляется в список отдельно (initialChatIds).
  const page = await db.contact.findMany({
    where: { companyId: viewer.companyId, lastMessageAt: { not: null } },
    orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
    skip: offset,
    take: limit + 1,
    select: { id: true },
  })
  return { ids: page.slice(0, limit).map((c) => c.id), hasMore: page.length > limit, nextOffset: offset + Math.min(limit, page.length) }
}

// Первая порция для страницы: свежие чаты + закреплённые + из папок сотрудника + открытый чат (даже если он старый).
export async function initialChatIds(viewer: Viewer, selectedId: string | null) {
  const [page, pins, folderLinks] = await Promise.all([
    chatPage(viewer, 0),
    db.chatPin.findMany({ where: { userId: viewer.id }, select: { contactId: true } }),
    db.chatFolderContact.findMany({ where: { folder: { userId: viewer.id } }, select: { contactId: true }, take: 2000 }),
  ])
  const extra = [...pins.map((p) => p.contactId), ...folderLinks.map((f) => f.contactId), ...(selectedId ? [selectedId] : [])]
  const ids = [...new Set([...page.ids, ...extra])]
  return { ids, hasMore: page.hasMore, nextOffset: page.nextOffset }
}

export { companyCode }

// Номер сделки у клиента (D-0001, D-0002…) — порядок создания его сделок; считаем в базе только для нужных сделок.
export async function dealRanks(companyId: string, ids: string[]) {
  if (!ids.length) return new Map<string, number>()
  const rows = await db.$queryRaw<{ id: string; rn: bigint }[]>`
    SELECT id, rn FROM (
      SELECT id, ROW_NUMBER() OVER (PARTITION BY "contactId" ORDER BY "createdAt" ASC, id ASC) AS rn FROM "Deal" WHERE "companyId" = ${companyId}
    ) t WHERE id = ANY(${ids}::text[])
  `
  return new Map(rows.map((r) => [r.id, Number(r.rn)]))
}
