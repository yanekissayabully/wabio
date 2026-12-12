import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { gateAddon } from '@/lib/billing'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

const RESPONSE_TIME_CAP_MS = 24 * 60 * 60 * 1000 // сообщения, на которые ответили дольше суток, не считаем в среднюю —
// иначе один ответ через три дня выносит всю статистику (тот же принцип, что и 24-часовое окно WhatsApp)

// GET /api/analytics/summary?days=7|30|90 — сводка для дашборда в Настройках.
// Только владелец/админ — у агента нет причин видеть выручку и метрики по всей команде.
export async function GET(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const addonBlocked = await gateAddon(dbUser.companyId, 'analytics')
  if (addonBlocked) return addonBlocked

  const daysParam = Number(req.nextUrl.searchParams.get('days'))
  const days = [7, 30, 90].includes(daysParam) ? daysParam : 30
  const now = new Date()
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
  const companyId = dbUser.companyId

  // Выиграна/проиграна за период — сделка сейчас в «успешном»/«проваленном» этапе и закрыта в периоде. Дата закрытия —
  // wonAt/lostAt, а у сделок без неё (заведены сразу в закрытом этапе, импорт, старые данные) — вход в этап.
  // Раньше считали только по wonAt, и сделки «Вручено ✅» без даты не попадали в выручку, хотя «Команда» их видит.
  const wonWhere = { companyId, pipelineStage: { isWon: true }, OR: [{ wonAt: { gte: since } }, { wonAt: null, stageEnteredAt: { gte: since } }] }
  const lostWhere = { companyId, pipelineStage: { isLost: true }, OR: [{ lostAt: { gte: since } }, { lostAt: null, stageEnteredAt: { gte: since } }] }

  const [messages, newContactsCount, dealsCreated, dealsWon, dealsLost, stages, team, outboundBySender] = await Promise.all([
    db.message.findMany({
      where: { companyId, createdAt: { gte: since } },
      select: { contactId: true, direction: true, createdAt: true, automated: true },
      orderBy: [{ contactId: 'asc' }, { createdAt: 'asc' }],
    }),
    db.contact.count({ where: { companyId, createdAt: { gte: since } } }),
    db.deal.count({ where: { companyId, createdAt: { gte: since } } }),
    db.deal.findMany({ where: wonWhere, select: { budget: true } }),
    db.deal.count({ where: lostWhere }),
    db.pipelineStage.findMany({ where: { companyId }, orderBy: [{ pipeline: { order: 'asc' } }, { order: 'asc' }], include: { _count: { select: { deals: true } }, pipeline: { select: { name: true } } } }),
    db.user.findMany({ where: { companyId }, select: { id: true, name: true, email: true } }),
    db.message.groupBy({ by: ['senderId'], where: { companyId, direction: 'OUTBOUND', createdAt: { gte: since }, senderId: { not: null } }, _count: { _all: true } }),
  ])

  // Время ответа: идём по сообщениям каждого контакта по порядку, засекаем
  // первое неотвеченное входящее и меряем до первого исходящего после него.
  const responseSamples: number[] = []
  let pendingContactId: string | null = null
  let pendingSince: Date | null = null
  for (const m of messages) {
    if (m.contactId !== pendingContactId) { pendingContactId = m.contactId; pendingSince = null }
    if (m.direction === 'INBOUND') {
      if (!pendingSince) pendingSince = m.createdAt
    } else if (m.automated) {
      // Автоответ бота или AI-передача — не ответ сотрудника: часы идут дальше до живого ответа.
    } else if (pendingSince) {
      const delta = m.createdAt.getTime() - pendingSince.getTime()
      if (delta >= 0 && delta <= RESPONSE_TIME_CAP_MS) responseSamples.push(delta)
      pendingSince = null
    }
  }
  const avgResponseMinutes = responseSamples.length
    ? Math.round(responseSamples.reduce((s, v) => s + v, 0) / responseSamples.length / 60000)
    : null

  // Диалоги за период — уникальные контакты, писавшие или получавшие сообщение.
  const activeContacts = new Set(messages.map((m) => m.contactId)).size

  // Объём сообщений по дням — для графика (входящие/исходящие).
  const dayKey = (d: Date) => d.toISOString().slice(0, 10)
  const volumeMap = new Map<string, { inbound: number; outbound: number }>()
  for (let i = 0; i < days; i++) {
    const d = new Date(since.getTime() + i * 24 * 60 * 60 * 1000)
    volumeMap.set(dayKey(d), { inbound: 0, outbound: 0 })
  }
  for (const m of messages) {
    const key = dayKey(m.createdAt)
    const bucket = volumeMap.get(key)
    if (!bucket) continue
    if (m.direction === 'INBOUND') bucket.inbound++
    else bucket.outbound++
  }
  const volume = Array.from(volumeMap.entries()).map(([date, v]) => ({ date, ...v }))

  const revenue = dealsWon.reduce((s, d) => s + (d.budget ?? 0), 0)
  const resolvedCount = dealsWon.length + dealsLost
  const conversionRate = resolvedCount > 0 ? Math.round((dealsWon.length / resolvedCount) * 100) : null

  const sentCountBySender = new Map(outboundBySender.map((r) => [r.senderId, r._count._all]))
  const dealsWonBySender = await db.deal.groupBy({ by: ['assigneeId'], where: { ...wonWhere, assigneeId: { not: null } }, _count: { _all: true } })
  const wonCountByAssignee = new Map(dealsWonBySender.map((r) => [r.assigneeId, r._count._all]))
  // «В работе» — открытые сделки (этап не успешный и не проваленный), как в «Команде». Раньше считали по статусу чата,
  // и туда попадали уже закрытые сделки с живым чатом: 80 против 34.
  const activeDealsBySender = await db.deal.groupBy({ by: ['assigneeId'], where: { companyId, assigneeId: { not: null }, pipelineStage: { isWon: false, isLost: false } }, _count: { _all: true } })
  const activeCountByAssignee = new Map(activeDealsBySender.map((r) => [r.assigneeId, r._count._all]))

  const leaderboard = team
    .map((u) => ({
      id: u.id,
      name: u.name || u.email,
      sent: sentCountBySender.get(u.id) ?? 0,
      won: wonCountByAssignee.get(u.id) ?? 0,
      active: activeCountByAssignee.get(u.id) ?? 0,
    }))
    .filter((u) => u.sent > 0 || u.won > 0 || u.active > 0)
    .sort((a, b) => b.sent - a.sent)

  return Response.json({
    days,
    kpi: {
      activeContacts,
      newContacts: newContactsCount,
      avgResponseMinutes,
      conversionRate,
      revenue,
      dealsCreated,
      dealsWon: dealsWon.length,
      dealsLost,
    },
    volume,
    funnel: stages.map((s) => ({ id: s.id, name: s.name, pipeline: s.pipeline.name, count: s._count.deals, isWon: s.isWon, isLost: s.isLost })),
    leaderboard,
  })
}
