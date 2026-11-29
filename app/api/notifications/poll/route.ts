import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { runNoReplyAutomations, runStuckAutomations } from '@/lib/automations-engine'
import { maybeSyncKaspi } from '@/lib/kaspi-shop'
import { runNoReplyFlows } from '@/lib/flows-engine'

export const runtime = 'nodejs'

const SLA_MINUTES = 12

// Тяжёлые проверки (правила «нет ответа», «стоит на этапе», бот-цепочки, Kaspi) — не на каждый опрос (каждые 5 с
// из каждой открытой вкладки), а не чаще раза в минуту на компанию в пределах одного экземпляра функции.
const HEAVY_EVERY_MS = 60_000
const lastHeavy = new Map<string, number>()
function heavyDue(key: string, now: number) {
  const prev = lastHeavy.get(key) ?? 0
  if (now - prev < HEAVY_EVERY_MS) return false
  lastHeavy.set(key, now)
  return true
}

// GET /api/notifications/poll?since=<ISO> — лёгкий поллинг для звуковых/визуальных
// уведомлений в инбоксе: новые входящие сообщения (с учётом прав AGENT — как
// и в /inbox), новые заявки (сделки), назначенные текущему пользователю, новые
// задачи, назначенные ему кем-то другим, и живая SLA-проверка "клиент ждёт
// ответа 12+ минут" (создаёт задачу-напоминание тут же, по месту — крону на
// тарифе Vercel Hobby нельзя доверить минутную точность, только раз в сутки).
export async function GET(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const sinceParam = req.nextUrl.searchParams.get('since')
  const since = sinceParam && !isNaN(Date.parse(sinceParam)) ? new Date(sinceParam) : new Date()
  const now = new Date()

  // Права доступа на чаты — та же логика, что и в app/inbox/page.tsx: AGENT
  // видит только свои и ещё не разобранные диалоги. Эти два запроса друг от
  // друга не зависят (карта строится из обоих результатов в памяти) — параллельно.
  // Агент видит чат, если по нему нет открытой сделки, закреплённой за кем-то другим. Условие уходит в сам запрос,
  // а не строится из выгрузки ВСЕХ контактов и сделок компании на каждый опрос (раньше это были десятки КБ
  // каждые 5 секунд на каждую вкладку и основной источник трафика базы).
  const isAgent = dbUser.role === 'AGENT'
  const othersOpenDeal = {
    deals: { some: { pipelineStage: { isWon: false, isLost: false }, assigneeId: { not: null }, NOT: { assigneeId: dbUser.id } } },
  }

  // Раньше все запросы этого роута шли строго последовательно один за другим
  // (5-8 круговых обращений к базе подряд на КАЖДЫЙ опрос, который летит раз
  // в 5 секунд, пока открыт инбокс) — при любой задержке сети/пула соединений
  // Neon это складывалось в заметные просадки. Ни один из запросов ниже не
  // зависит от результата другого — параллелим через Promise.all.
  const slaCutoff = new Date(now.getTime() - SLA_MINUTES * 60 * 1000)
  const heavy = heavyDue(dbUser.companyId, now.getTime())
  // SLA-проверка «клиент ждёт 12+ минут» тянет все открытые сделки сотрудника с последним сообщением — тоже раз в минуту
  // (на сотрудника), а не на каждый опрос: точности в минуту для 12-минутного порога хватает с запасом.
  const slaDue = heavyDue(`sla:${dbUser.id}`, now.getTime())
  const [messages, assignedDeals, assignedTasks, slaCandidates, , , otherChanges, changedContacts, changedDeals] = await Promise.all([
    db.message.findMany({
      where: {
        companyId: dbUser.companyId,
        direction: 'INBOUND',
        createdAt: { gt: since, lte: now },
        ...(isAgent ? { contact: { NOT: othersOpenDeal } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      include: { contact: { select: { id: true, name: true, waId: true } } },
      take: 30,
    }),
    db.deal.findMany({
      where: { companyId: dbUser.companyId, assigneeId: dbUser.id, assignedAt: { gt: since, lte: now } },
      orderBy: { assignedAt: 'asc' },
      include: { contact: { select: { id: true, name: true, waId: true } } },
      take: 30,
    }),
    db.task.findMany({
      where: {
        companyId: dbUser.companyId,
        assigneeId: dbUser.id,
        assignedAt: { gt: since, lte: now },
        createdById: { not: dbUser.id }, // не уведомлять о задачах, которые сам себе поставил
      },
      orderBy: { assignedAt: 'asc' },
      include: { createdBy: { select: { id: true, name: true, email: true } } },
      take: 30,
    }),
    // Живой SLA-чек: сделки этого пользователя, где клиент последний раз писал
    // 12+ минут назад и менеджер ещё не ответил (chatStatus всё ещё IN_PROGRESS —
    // ответ сразу переводит его в WAITING_CLIENT, см. lib/chat-status.ts).
    slaDue
      ? db.deal.findMany({
          where: {
            companyId: dbUser.companyId,
            assigneeId: dbUser.id,
            chatStatus: 'IN_PROGRESS',
            slaReminderAt: null,
            pipelineStage: { isWon: false, isLost: false },
          },
          include: { contact: { include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } } } },
        })
      : Promise.resolve([]),
    // Автоматизации/цепочки с триггером "нет ответа N минут" — та же причина,
    // что и у SLA-чека выше (крону на Vercel Hobby нельзя доверить минутную
    // точность). Дедуп от повторного срабатывания — внутри самих движков.
    // + «сделка стоит на этапе N дней» — та же частота проверки.
    heavy ? runNoReplyAutomations(dbUser.companyId, now).then(async (n) => { maybeSyncKaspi(dbUser.companyId); return n + (await runStuckAutomations(dbUser.companyId, now)) }) : Promise.resolve(0),
    heavy ? runNoReplyFlows(dbUser.companyId, now) : Promise.resolve(0),
    // Живой сигнал "что-то ещё изменилось" (не входящее сообщение — те уже
    // ловятся выше отдельно) — сделка перетащена на другой этап, тег
    // добавлен, задача закрыта и т.д. Journal action-log (ActivityLog,
    // см. lib/activity-log.ts) уже пишет вообще всё автоматически, так что
    // не нужно перечислять модели по отдельности — просто спрашиваем, было
    // ли что-то новое с прошлого опроса, и если да — клиент сам дёрнет
    // router.refresh() и подтянет свежие данные без ручной перезагрузки.
    // Считаем только действия людей: записи от вебхуков и фоновых задач (actorUserId пустой) сопровождаются
    // новым сообщением, которое поймано выше, и не должны перезагружать страницу у всех открытых вкладок.
    // Свои действия не считаем: их результат пользователь и так уже видит у себя на экране.
    db.activityLog.count({ where: { companyId: dbUser.companyId, actorUserId: { not: null, notIn: [dbUser.id] }, createdAt: { gt: since, lte: now } } }),
    // Какие именно чаты изменились с прошлого опроса — новое сообщение в любую сторону (lastMessageAt двигают и входящие,
    // и ответы коллег) или правка открытой сделки (статус, ответственный, этап). Клиент дотягивает только эти строки
    // (/api/chats/list?ids=…), а не пересобирает на сервере весь инбокс — раньше это и съедало процессорное время.
    db.contact.findMany({ where: { companyId: dbUser.companyId, lastMessageAt: { gt: since, lte: now } }, select: { id: true }, take: 100 }),
    db.deal.findMany({ where: { companyId: dbUser.companyId, updatedAt: { gt: since, lte: now } }, select: { contactId: true }, take: 100 }),
  ])

  const slaAlerts: { id: string; title: string; contactName: string }[] = []
  for (const deal of slaCandidates) {
    const lastMsg = deal.contact.messages[0]
    if (!lastMsg || lastMsg.direction !== 'INBOUND' || lastMsg.createdAt > slaCutoff) continue
    const contactName = deal.contact.name || `+${deal.contact.waId}`
    await db.$transaction([
      db.task.create({
        data: {
          companyId: dbUser.companyId,
          dealId: deal.id,
          assigneeId: dbUser.id,
          title: `Ответить клиенту: ${contactName}`,
          description: `Клиент написал и ${SLA_MINUTES}+ минут не получил ответа.`,
          dueAt: now,
        },
      }),
      db.deal.update({ where: { id: deal.id }, data: { slaReminderAt: now } }),
    ])
    slaAlerts.push({ id: deal.id, title: deal.title, contactName })
  }

  return Response.json({
    now: now.toISOString(),
    messages: messages.map((m) => ({
      id: m.id,
      contactId: m.contact.id,
      contactName: m.contact.name || `+${m.contact.waId}`,
      preview: m.body ? m.body.slice(0, 140) : m.type === 'text' ? '' : `[${m.type}]`,
      createdAt: m.createdAt.toISOString(),
    })),
    assignedDeals: assignedDeals.map((d) => ({
      id: d.id,
      title: d.title,
      contactName: d.contact.name || `+${d.contact.waId}`,
      assignedAt: d.assignedAt!.toISOString(),
    })),
    assignedTasks: assignedTasks.map((t) => ({
      id: t.id,
      title: t.title,
      createdByName: t.createdBy?.name || t.createdBy?.email || 'Кто-то',
      assignedAt: t.assignedAt!.toISOString(),
    })),
    slaAlerts,
    hasOtherChanges: otherChanges > 0,
    changedContactIds: [...new Set([...messages.map((m) => m.contact.id), ...changedContacts.map((c) => c.id), ...changedDeals.map((d) => d.contactId)])].slice(0, 100),
  })
}
