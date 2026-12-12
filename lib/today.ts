import { db } from '@/lib/db'

// «Кому написать сегодня»: короткий список действий для менеджера, посчитанный по данным CRM (без AI-запросов,
// поэтому бесплатно и мгновенно). Четыре группы:
//  waiting  — клиент написал последним и ждёт ответа (самые давние сверху);
//  followUp — мы написали последними, а клиент молчит 2+ дня по открытой сделке: пора напомнить;
//  tasks    — мои незакрытые задачи со сроком сегодня или просроченные;
//  stuck    — открытая сделка 7+ дней не двигается по этапам.
// Агент видит только свои и неразобранные сделки (та же логика, что в инбоксе).

export type TodayItem = {
  kind: 'waiting' | 'followUp' | 'task' | 'stuck' | 'payment'
  contactId: string | null
  dealId: string | null
  title: string // имя клиента или название задачи
  detail: string // стадия, превью сообщения и т.п.
  since: string // ISO: с какого момента ждём / молчит / стоит / срок задачи
  assigneeName: string | null
  taskId?: string // для задач: отметить выполненной прямо из «Сегодня»
}

const FOLLOW_UP_AFTER_MS = 2 * 86_400_000
const STUCK_AFTER_MS = 7 * 86_400_000
const LIMIT = 25

export async function buildToday(user: { id: string; companyId: string; role: string }, now = new Date()) {
  const isAgent = user.role === 'AGENT'
  const openDeals = await db.deal.findMany({
    where: {
      companyId: user.companyId,
      isWorkingChat: false,
      pipelineStage: { isWon: false, isLost: false },
      ...(isAgent ? { OR: [{ assigneeId: user.id }, { assigneeId: null }] } : {}),
    },
    select: {
      id: true,
      title: true,
      contactId: true,
      stageEnteredAt: true,
      pipelineStage: { select: { name: true } },
      assignee: { select: { name: true, email: true } },
      contact: { select: { name: true, waId: true, username: true } },
    },
  })

  // Последнее сообщение по каждому контакту этих сделок — одним запросом (LATERAL по индексу contactId+createdAt).
  const contactIds = [...new Set(openDeals.map((d) => d.contactId))]
  const lastRows = contactIds.length
    ? await db.$queryRaw<{ contactId: string; direction: string; body: string | null; type: string; createdAt: Date }[]>`
        SELECT c.id AS "contactId", m.direction::text AS direction, m.body, m.type, m."createdAt"
        FROM unnest(${contactIds}::text[]) AS c(id)
        JOIN LATERAL (
          SELECT direction, body, type, "createdAt" FROM "Message"
          WHERE "contactId" = c.id AND NOT (direction = 'OUTBOUND' AND automated) -- автоответ бота — не ответ менеджера
          ORDER BY "createdAt" DESC LIMIT 1
        ) m ON true
      `
    : []
  const last = new Map(lastRows.map((r) => [r.contactId, r]))

  const label = (d: (typeof openDeals)[number]) => d.contact.name || (d.contact.username ? `@${d.contact.username}` : d.title)
  const who = (d: (typeof openDeals)[number]) => d.assignee?.name || d.assignee?.email || null
  const preview = (m: { body: string | null; type: string }) => (m.body ? m.body.slice(0, 120) : `[${m.type}]`)

  const waiting: TodayItem[] = []
  const followUp: TodayItem[] = []
  const stuck: TodayItem[] = []
  const seen = new Set<string>() // один контакт — в одной группе
  for (const d of openDeals) {
    const m = last.get(d.contactId)
    if (m && m.direction === 'INBOUND' && !seen.has(d.contactId)) {
      waiting.push({ kind: 'waiting', contactId: d.contactId, dealId: d.id, title: label(d), detail: preview(m), since: m.createdAt.toISOString(), assigneeName: who(d) })
      seen.add(d.contactId)
    } else if (m && m.direction === 'OUTBOUND' && now.getTime() - m.createdAt.getTime() > FOLLOW_UP_AFTER_MS && !seen.has(d.contactId)) {
      followUp.push({ kind: 'followUp', contactId: d.contactId, dealId: d.id, title: label(d), detail: d.pipelineStage.name, since: m.createdAt.toISOString(), assigneeName: who(d) })
      seen.add(d.contactId)
    } else if (now.getTime() - d.stageEnteredAt.getTime() > STUCK_AFTER_MS && !seen.has(d.contactId)) {
      stuck.push({ kind: 'stuck', contactId: d.contactId, dealId: d.id, title: label(d), detail: d.pipelineStage.name, since: d.stageEnteredAt.toISOString(), assigneeName: who(d) })
      seen.add(d.contactId)
    }
  }

  const endOfDay = new Date(now)
  endOfDay.setUTCHours(23, 59, 59, 999)
  const taskRows = await db.task.findMany({
    where: { companyId: user.companyId, assigneeId: user.id, done: false, dueAt: { lte: endOfDay } },
    orderBy: { dueAt: 'asc' },
    take: LIMIT,
    select: { id: true, title: true, dueAt: true, deal: { select: { id: true, contactId: true, title: true } } },
  })
  const tasks: TodayItem[] = taskRows.map((t) => ({
    kind: 'task', taskId: t.id, contactId: t.deal?.contactId ?? null, dealId: t.deal?.id ?? null, title: t.title, detail: t.deal?.title ?? '', since: (t.dueAt ?? now).toISOString(), assigneeName: null,
  }))

  // Чеки Kaspi из чатов, которые ждут подтверждения (агент — только по своим и неразобранным сделкам).
  const pendingRows = await db.payment.findMany({
    where: {
      companyId: user.companyId,
      status: 'PENDING',
      ...(isAgent ? { OR: [{ deal: { assigneeId: user.id } }, { deal: { assigneeId: null } }, { dealId: null }] } : {}),
    },
    orderBy: { createdAt: 'asc' },
    take: LIMIT,
    select: { amount: true, createdAt: true, contactId: true, dealId: true, deal: { select: { title: true, contact: { select: { name: true, username: true } } } } },
  })
  const payments: TodayItem[] = pendingRows.map((p) => ({
    kind: 'payment',
    contactId: p.contactId,
    dealId: p.dealId,
    title: p.deal?.contact.name || (p.deal?.contact.username ? `@${p.deal.contact.username}` : p.deal?.title || 'Клиент'),
    detail: p.amount > 0 ? `Чек Kaspi на ${p.amount.toLocaleString('ru-RU')} ₸` : 'Чек Kaspi, сумма не распознана',
    since: p.createdAt.toISOString(),
    assigneeName: null,
  }))

  const byOldest = (a: TodayItem, b: TodayItem) => a.since.localeCompare(b.since)
  return {
    waiting: waiting.sort(byOldest).slice(0, LIMIT),
    followUp: followUp.sort(byOldest).slice(0, LIMIT),
    tasks,
    stuck: stuck.sort(byOldest).slice(0, LIMIT),
    payments,
    counts: { waiting: waiting.length, followUp: followUp.length, tasks: taskRows.length, stuck: stuck.length, payments: payments.length },
  }
}
