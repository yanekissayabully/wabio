import { db } from '@/lib/db'
import type { Prisma } from '@prisma/client'
import { AiError, TEXT_MODEL, guard, record, textCost } from '@/lib/ai'

// Ежедневная AI-оценка диалогов: ночью (cron) берём вчерашние переписки, где менеджер отвечал клиенту, и оцениваем
// каждую по шести критериям. Результат — ConversationScore; владелец видит средние баллы по менеджерам и худшие
// диалоги с комментариями. Чтобы не тратить лишнего, оцениваем не больше MAX_PER_COMPANY диалогов за ночь
// (самые активные), а переписку дня обрезаем до 60 сообщений.

const MAX_PER_COMPANY = 25
const MAX_MESSAGES = 60
const CONCURRENCY = 4

export const CRITERIA = ['greeting', 'speed', 'need', 'price', 'nextStep', 'politeness'] as const
type Criteria = Record<(typeof CRITERIA)[number], number>

const SCORE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['score', 'criteria', 'comment'],
  properties: {
    score: { type: 'integer', description: 'Итоговая оценка работы менеджера, 1–10' },
    criteria: {
      type: 'object',
      additionalProperties: false,
      required: [...CRITERIA],
      properties: Object.fromEntries(CRITERIA.map((c) => [c, { type: 'integer' }])),
    },
    comment: { type: 'string', description: 'Одно-два предложения: что хорошо и что улучшить, по-русски' },
  },
} as const

const clamp = (n: unknown) => Math.min(10, Math.max(1, Math.round(Number(n) || 1)))

export function dayKey(d: Date) {
  return d.toISOString().slice(0, 10)
}

// Оценка одного диалога за день. Возвращает null, если в этот день менеджер не отвечал.
async function scoreConversation(companyId: string, contactId: string, day: string, client: Awaited<ReturnType<typeof guard>>['client']) {
  const from = new Date(`${day}T00:00:00.000Z`)
  const to = new Date(from.getTime() + 86_400_000)
  const messages = await db.message.findMany({ where: { contactId, createdAt: { gte: from, lt: to } }, orderBy: { createdAt: 'asc' }, take: MAX_MESSAGES })
  const outbound = messages.filter((m) => m.direction === 'OUTBOUND' && m.senderId)
  if (outbound.length === 0) return null

  // Чей это диалог: менеджер, который написал больше всех сообщений за день.
  const bySender = new Map<string, number>()
  for (const m of outbound) bySender.set(m.senderId!, (bySender.get(m.senderId!) ?? 0) + 1)
  const userId = [...bySender.entries()].sort((a, b) => b[1] - a[1])[0][0]

  const transcript = messages
    .map((m) => `${m.createdAt.toISOString().slice(11, 16)} ${m.direction === 'INBOUND' ? 'Клиент' : 'Менеджер'}: ${m.transcript ? `[голосовое] ${m.transcript}` : m.body || `[${m.type}]`}`)
    .join('\n')

  const res = await client.responses.create({
    model: TEXT_MODEL,
    instructions: [
      'Ты руководитель отдела продаж. Оцени работу менеджера в переписке с клиентом за день по шкале 1–10.',
      'Критерии: greeting — приветствие и представление; speed — скорость ответов (по времени сообщений); need — выявил ли потребность (вопросы);',
      'price — как работал с ценой и возражениями (если о цене не говорили — оцени по уместности); nextStep — договорился ли о следующем шаге;',
      'politeness — вежливость и грамотность. score — общая оценка. Будь справедлив и конкретен, не завышай.',
    ].join('\n'),
    input: transcript,
    reasoning: { effort: 'low' },
    max_output_tokens: 2000,
    store: false,
    text: { format: { type: 'json_schema', name: 'conversation_score', schema: SCORE_SCHEMA as unknown as Record<string, unknown>, strict: true } },
  })
  await record(companyId, textCost(TEXT_MODEL, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0))
  const parsed = JSON.parse(res.output_text) as { score: number; criteria: Criteria; comment: string }
  const criteria = Object.fromEntries(CRITERIA.map((c) => [c, clamp(parsed.criteria?.[c])])) as Criteria
  return db.conversationScore.upsert({
    where: { contactId_day: { contactId, day } },
    update: { userId, score: clamp(parsed.score), criteria, comment: String(parsed.comment ?? '').slice(0, 500) },
    create: { companyId, contactId, userId, day, score: clamp(parsed.score), criteria, comment: String(parsed.comment ?? '').slice(0, 500) },
  })
}

// Оценить диалоги одной компании за день. Уже оценённые пропускаются (повторный запуск безопасен);
// с rescoreStale — переоцениваются те, где после оценки менеджер ещё писал (для сегодняшнего дня по кнопке).
export async function scoreCompanyDay(companyId: string, day: string, opts: { rescoreStale?: boolean } = {}) {
  let ctx
  try {
    ctx = await guard(companyId)
  } catch (e) {
    if (e instanceof AiError) return { companyId, skipped: e.code }
    throw e
  }
  const from = new Date(`${day}T00:00:00.000Z`)
  const to = new Date(from.getTime() + 86_400_000)
  const active = await db.message.groupBy({
    by: ['contactId'],
    where: { companyId, direction: 'OUTBOUND', senderId: { not: null }, createdAt: { gte: from, lt: to } },
    _count: { _all: true },
    _max: { createdAt: true },
    orderBy: { _count: { contactId: 'desc' } },
    take: MAX_PER_COMPANY,
  })
  const done = new Map((await db.conversationScore.findMany({ where: { companyId, day }, select: { contactId: true, updatedAt: true } })).map((s) => [s.contactId, s.updatedAt]))
  const queue = active
    .filter((a) => {
      const scoredAt = done.get(a.contactId)
      if (!scoredAt) return true
      return !!opts.rescoreStale && !!a._max.createdAt && a._max.createdAt > scoredAt
    })
    .map((a) => a.contactId)

  let scored = 0
  let failed = 0
  // Небольшой параллелизм: быстрее, но не упираемся в лимиты OpenAI.
  for (let i = 0; i < queue.length; i += CONCURRENCY) {
    const batch = queue.slice(i, i + CONCURRENCY)
    const results = await Promise.allSettled(batch.map((contactId) => scoreConversation(companyId, contactId, day, ctx.client)))
    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) scored++
      else if (r.status === 'rejected') {
        failed++
        console.error('conversation scoring failed:', r.reason)
      }
    }
  }
  return { companyId, scored, failed }
}

// Для cron: все компании, где AI включён и вчера менеджеры кому-то отвечали.
export async function scoreYesterday(now = new Date()) {
  const day = dayKey(new Date(now.getTime() - 86_400_000))
  const from = new Date(`${day}T00:00:00.000Z`)
  const companies = await db.message.groupBy({
    by: ['companyId'],
    where: { direction: 'OUTBOUND', senderId: { not: null }, createdAt: { gte: from, lt: new Date(from.getTime() + 86_400_000) } },
  })
  // Компании параллельно: внутри каждой свой небольшой параллелизм, так ночной запуск укладывается во время функции.
  const settled = await Promise.allSettled(companies.map((c) => scoreCompanyDay(c.companyId, day)))
  const results = settled.map((r, i) => (r.status === 'fulfilled' ? r.value : { companyId: companies[i].companyId, error: String(r.reason) }))
  return { day, results }
}

// Сводка для экрана «Оценка диалогов»: средние по менеджерам за период и худшие диалоги.
export async function scoringReport(companyId: string, days: number) {
  const since = dayKey(new Date(Date.now() - days * 86_400_000))
  const scores = await db.conversationScore.findMany({
    where: { companyId, day: { gte: since } },
    orderBy: { day: 'desc' },
    include: { user: { select: { id: true, name: true, email: true } } },
  })
  const byUser = new Map<string, { name: string; count: number; sum: number; criteria: Record<string, number> }>()
  for (const s of scores) {
    const key = s.userId ?? 'none'
    const row = byUser.get(key) ?? { name: s.user?.name || s.user?.email || '—', count: 0, sum: 0, criteria: Object.fromEntries(CRITERIA.map((c) => [c, 0])) }
    row.count++
    row.sum += s.score
    const crit = s.criteria as Record<string, number>
    for (const c of CRITERIA) row.criteria[c] += Number(crit?.[c]) || 0
    byUser.set(key, row)
  }
  const contactIds = [...new Set(scores.map((s) => s.contactId))]
  const contacts = await db.contact.findMany({ where: { id: { in: contactIds } }, select: { id: true, name: true, username: true, waId: true } })
  const contactName = new Map(contacts.map((c) => [c.id, c.name || (c.username ? `@${c.username}` : `+${c.waId}`)]))
  return {
    managers: [...byUser.entries()]
      .map(([userId, r]) => ({
        userId,
        name: r.name,
        count: r.count,
        average: Math.round((r.sum / r.count) * 10) / 10,
        criteria: Object.fromEntries(CRITERIA.map((c) => [c, Math.round((r.criteria[c] / r.count) * 10) / 10])),
      }))
      .sort((a, b) => b.average - a.average),
    worst: [...scores]
      .sort((a, b) => a.score - b.score)
      .slice(0, 10)
      .map((s) => ({ contactId: s.contactId, contactName: contactName.get(s.contactId) ?? '—', day: s.day, score: s.score, comment: s.comment, manager: s.user?.name || s.user?.email || '—' })),
  }
}

const INSIGHT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'strengths', 'problems', 'managers', 'actions'],
  properties: {
    summary: { type: 'string', description: 'Главный вывод о работе отдела продаж, 2–3 предложения' },
    strengths: { type: 'array', items: { type: 'string' }, description: 'Что получается хорошо, 2–4 пункта' },
    problems: { type: 'array', items: { type: 'string' }, description: 'Повторяющиеся ошибки, от самой дорогой, 2–5 пунктов' },
    managers: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['name', 'advice'], properties: { name: { type: 'string' }, advice: { type: 'string', description: 'Один конкретный совет этому менеджеру' } } },
    },
    actions: { type: 'array', items: { type: 'string' }, description: 'Что руководителю сделать на этой неделе, 2–4 пункта' },
  },
} as const

export type ScoringInsightReport = { summary: string; strengths: string[]; problems: string[]; managers: { name: string; advice: string }[]; actions: string[] }

// По кнопке «Получить AI-анализ»: сначала оцениваем то, что ещё не оценено (вчера — если ночной запуск не успел;
// сегодня — свежие переписки и диалоги, где после оценки менеджер ещё писал), затем AI читает все оценки
// и комментарии за период и пишет выводы для руководителя. Результат сохраняется (ScoringInsight).
export async function analyzeNow(companyId: string, userId: string, days: number, now = new Date()) {
  const { client } = await guard(companyId) // ошибки AI (выключен, лимит, нет ключа) — сразу наружу
  const today = dayKey(now)
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000))
  const runs = await Promise.all([scoreCompanyDay(companyId, yesterday), scoreCompanyDay(companyId, today, { rescoreStale: true })])
  const scored = runs.reduce((sum, r) => sum + ('scored' in r ? r.scored ?? 0 : 0), 0)

  const since = dayKey(new Date(now.getTime() - days * 86_400_000))
  const scores = await db.conversationScore.findMany({
    where: { companyId, day: { gte: since } },
    orderBy: { day: 'desc' },
    take: 150,
    include: { user: { select: { name: true, email: true } } },
  })
  if (scores.length === 0) return { scored, insight: null }

  const report = await scoringReport(companyId, days)
  const managersBlock = report.managers
    .map((m) => `${m.name}: диалогов ${m.count}, средняя ${m.average}; ${CRITERIA.map((c) => `${c} ${m.criteria[c]}`).join(', ')}`)
    .join('\n')
  const comments = scores.map((s) => `${s.day} · ${s.user?.name || s.user?.email || '—'} · ${s.score}/10 · ${s.comment}`).join('\n')

  const res = await client.responses.create({
    model: TEXT_MODEL,
    instructions: [
      'Ты опытный руководитель отдела продаж и тренер менеджеров. Тебе дают оценки переписок менеджеров с клиентами',
      `за последние ${days} дней: средние по критериям (1–10) и комментарии к каждому диалогу.`,
      'Критерии: greeting — приветствие, speed — скорость ответа, need — выявление потребности, price — работа с ценой и возражениями,',
      'nextStep — следующий шаг, politeness — вежливость и грамотность.',
      'Найди закономерности: что повторяется, что сильнее всего мешает продажам, кому что подтянуть. Пиши по-русски, конкретно,',
      'без воды и общих фраз, опирайся только на данные. В managers — по одному пункту на каждого менеджера из списка.',
    ].join('\n'),
    input: `Средние по менеджерам:\n${managersBlock}\n\nКомментарии к диалогам:\n${comments}`,
    reasoning: { effort: 'low' },
    max_output_tokens: 4000,
    store: false,
    text: { format: { type: 'json_schema', name: 'scoring_insight', schema: INSIGHT_SCHEMA as unknown as Record<string, unknown>, strict: true } },
  })
  await record(companyId, textCost(TEXT_MODEL, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0))
  let parsed: ScoringInsightReport
  try {
    parsed = JSON.parse(res.output_text) as ScoringInsightReport
  } catch {
    throw new AiError('failed', 'AI не смог подготовить выводы, попробуйте ещё раз')
  }
  const insight = await db.scoringInsight.create({
    data: { companyId, days, createdById: userId, report: parsed as unknown as Prisma.InputJsonValue },
  })
  return { scored, insight: { createdAt: insight.createdAt, days, report: parsed } }
}

export async function latestInsight(companyId: string) {
  const i = await db.scoringInsight.findFirst({ where: { companyId }, orderBy: { createdAt: 'desc' } })
  return i ? { createdAt: i.createdAt, days: i.days, report: i.report as unknown as ScoringInsightReport } : null
}
