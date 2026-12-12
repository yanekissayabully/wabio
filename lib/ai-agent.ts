import { after } from 'next/server'
import { paymentLineForAi } from '@/lib/pipelines'
import { replyHint } from '@/lib/chat-messages'
import type { AiAgent } from '@prisma/client'
import { db } from '@/lib/db'
import { AiError, TEXT_MODEL, getAiSettings, guard, record, textCost, transcribeMessage } from '@/lib/ai'
import { sendTextToContact } from '@/lib/channel-send'
import { sendPushToUsers } from '@/lib/push'
import { matchesKeyword } from '@/lib/triggers'
import { catalogForPrompt } from '@/lib/catalog'

// AI-продавец: сам отвечает клиентам в WhatsApp, Telegram и Instagram по знаниям компании, доводит до записи или
// заказа и передаёт чат менеджеру, когда нужен человек. Всё настраивает компания (Настройки → AI-продавец):
// когда отвечать (всегда / вне рабочих часов / по своему расписанию), в каких каналах, правила продавца,
// слова для вызова менеджера, паузы. Цепочка проверок перед ответом — в agentReply; логика простая и защитная:
// если сомневаемся — молчим и оставляем чат людям.

export type Interval = { days: number[]; from: string; to: string }
export const CHANNELS = ['WHATSAPP', 'INSTAGRAM', 'TELEGRAM'] as const
export const HANDOFF_TEXT = 'Передаю ваш вопрос менеджеру, он ответит вам в ближайшее время.'

export const DEFAULT_AGENT = {
  enabled: false,
  name: '',
  channels: [...CHANNELS] as string[],
  scheduleMode: 'always',
  intervals: [{ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }] as Interval[],
  replyDelaySec: 10,
  instructions: '',
  handoffKeywords: ['менеджер', 'оператор', 'живой человек', 'позвоните'],
  handoffOnHot: true,
  managerPauseHours: 12,
  handoffPauseHours: 24,
  maxRepliesPerChat: 20,
  shareAppLinks: true,
}
export type AgentConfig = typeof DEFAULT_AGENT

export async function getAgent(companyId: string): Promise<AgentConfig> {
  const a = await db.aiAgent.findUnique({ where: { companyId } })
  if (!a) return { ...DEFAULT_AGENT }
  return fromRow(a)
}

function fromRow(a: AiAgent): AgentConfig {
  return {
    enabled: a.enabled,
    name: a.name,
    channels: a.channels,
    scheduleMode: a.scheduleMode,
    intervals: normalizeIntervals(a.intervals),
    replyDelaySec: a.replyDelaySec,
    instructions: a.instructions,
    handoffKeywords: a.handoffKeywords,
    handoffOnHot: a.handoffOnHot,
    managerPauseHours: a.managerPauseHours,
    handoffPauseHours: a.handoffPauseHours,
    maxRepliesPerChat: a.maxRepliesPerChat,
    shareAppLinks: a.shareAppLinks,
  }
}

// Проверка и сохранение настроек из формы: всё, что пришло не так, заменяется значением по умолчанию.
export function sanitizeAgent(raw: Record<string, unknown>): AgentConfig {
  const int = (v: unknown, min: number, max: number, def: number) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v)))) : def)
  const words = Array.isArray(raw.handoffKeywords) ? raw.handoffKeywords.map((w) => String(w).trim().slice(0, 40)).filter(Boolean).slice(0, 30) : DEFAULT_AGENT.handoffKeywords
  return {
    enabled: raw.enabled === true,
    name: String(raw.name ?? '').trim().slice(0, 40),
    channels: Array.isArray(raw.channels) ? CHANNELS.filter((c) => (raw.channels as unknown[]).includes(c)) : [...CHANNELS],
    scheduleMode: ['always', 'outside', 'inside'].includes(String(raw.scheduleMode)) ? String(raw.scheduleMode) : 'always',
    intervals: normalizeIntervals(raw.intervals),
    replyDelaySec: int(raw.replyDelaySec, 0, 30, DEFAULT_AGENT.replyDelaySec),
    instructions: String(raw.instructions ?? '').slice(0, 4000),
    handoffKeywords: words,
    handoffOnHot: raw.handoffOnHot !== false,
    managerPauseHours: int(raw.managerPauseHours, 0, 168, DEFAULT_AGENT.managerPauseHours),
    handoffPauseHours: int(raw.handoffPauseHours, 1, 720, DEFAULT_AGENT.handoffPauseHours),
    maxRepliesPerChat: int(raw.maxRepliesPerChat, 1, 200, DEFAULT_AGENT.maxRepliesPerChat),
    shareAppLinks: raw.shareAppLinks !== false,
  }
}

export async function saveAgent(companyId: string, cfg: AgentConfig) {
  const data = { ...cfg, intervals: cfg.intervals as unknown as object }
  return fromRow(await db.aiAgent.upsert({ where: { companyId }, update: data, create: { companyId, ...data } }))
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
export function normalizeIntervals(raw: unknown): Interval[] {
  if (!Array.isArray(raw)) return []
  return raw
    .slice(0, 14)
    .map((i) => ({
      days: Array.isArray(i?.days) ? [...new Set((i.days as unknown[]).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))] : [],
      from: TIME_RE.test(String(i?.from)) ? String(i.from) : '09:00',
      to: TIME_RE.test(String(i?.to)) ? String(i.to) : '18:00',
    }))
    .filter((i) => i.days.length > 0 && i.from !== i.to)
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

// Попадает ли момент в один из интервалов (время компании). Интервал «22:00–08:00» — через полночь.
export function inIntervals(intervals: Interval[], at: Date, tzOffsetMinutes: number) {
  const local = new Date(at.getTime() + tzOffsetMinutes * 60_000)
  const day = local.getUTCDay()
  const prev = (day + 6) % 7
  const min = local.getUTCHours() * 60 + local.getUTCMinutes()
  return intervals.some((iv) => {
    const from = toMin(iv.from)
    const to = toMin(iv.to)
    if (from < to) return iv.days.includes(day) && min >= from && min < to
    return (iv.days.includes(day) && min >= from) || (iv.days.includes(prev) && min < to)
  })
}

export function isOnDuty(agent: Pick<AgentConfig, 'scheduleMode' | 'intervals'>, at: Date, tzOffsetMinutes: number) {
  if (agent.scheduleMode === 'inside') return inIntervals(agent.intervals, at, tzOffsetMinutes)
  if (agent.scheduleMode === 'outside') return !inIntervals(agent.intervals, at, tzOffsetMinutes)
  return true
}

// ── Промпт ───────────────────────────────────────────────────────────────────────────────────────────────────

const REPLY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'handoff', 'handoffReason', 'clientName'],
  properties: {
    reply: { type: 'string', description: 'Сообщение клиенту. Пусто — только если отвечать не нужно (клиент написал «спасибо», «ок» после завершения)' },
    handoff: { type: 'boolean', description: 'true — нужен менеджер-человек' },
    handoffReason: { type: 'string', description: 'Коротко для менеджера: зачем нужен (пусто, если handoff=false)' },
    clientName: { type: 'string', description: 'Имя клиента, если он его назвал в переписке; иначе пусто' },
  },
} as const

type ModelReply = { reply: string; handoff: boolean; handoffReason: string; clientName: string }

const CHANNEL_NAMES: Record<string, string> = { WHATSAPP: 'WhatsApp', INSTAGRAM: 'Instagram', TELEGRAM: 'Telegram' }

async function buildInstructions(companyId: string, agent: AgentConfig, channel: string, extra: { dealLine?: string; clientName?: string | null }) {
  const [company, settings, snippets, apps, catalog] = await Promise.all([
    db.company.findUnique({ where: { id: companyId }, select: { name: true, timezoneOffsetMinutes: true } }),
    getAiSettings(companyId),
    db.snippet.findMany({ where: { companyId }, take: 40, select: { title: true, body: true } }),
    agent.shareAppLinks ? db.miniApp.findMany({ where: { companyId, isPublic: true }, select: { name: true, slug: true, description: true } }) : Promise.resolve([]),
    catalogForPrompt(companyId),
  ])
  const site = process.env.SITE_URL || 'https://wabio.kz'
  const tz = company?.timezoneOffsetMinutes ?? 300
  const now = new Date(Date.now() + tz * 60_000)
  const nowLine = `${now.toISOString().slice(0, 10)} ${now.toISOString().slice(11, 16)} (${['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'][now.getUTCDay()]})`
  return [
    `Ты — ${agent.name ? `${agent.name}, ` : ''}консультант по продажам компании «${company?.name ?? ''}». Пишешь клиенту в ${CHANNEL_NAMES[channel] ?? 'мессенджере'}.`,
    'Отвечай как живой сотрудник: коротко (1–4 предложения), тепло и по делу, без markdown и списков со звёздочками, на языке клиента (русский или казахский).',
    'Цель — помочь клиенту и довести до следующего шага: выясни, что ему нужно, ответь по фактам, предложи конкретное действие (запись, заказ, расчёт, звонок).',
    'Факты (цены, наличие, сроки, адреса, условия) бери ТОЛЬКО из каталога, сведений о компании, быстрых ответов и правил ниже. Цены — в первую очередь из каталога. Не выдумывай. Если нужных данных нет —',
    'честно скажи, что уточнишь, и поставь handoff=true с причиной. Не обещай скидок и условий, которых нет в данных. Никогда не проси данные банковских карт и пароли.',
    'Если клиент просит человека или менеджера, жалуется, злится, спор о деньгах или возврате — handoff=true, а в reply вежливо скажи, что передаёшь менеджеру.',
    agent.handoffOnHot
      ? 'Если клиент готов купить или оформить заказ (согласен на цену, спрашивает, как оплатить, оставляет адрес) — подтверди детали и поставь handoff=true, чтобы менеджер завершил продажу.'
      : 'Если клиент готов купить — сам подтверди детали заказа и следующий шаг; менеджера зови, только если без него никак.',
    'Не говори, что ты бот, без нужды. Если клиент прямо спросит, с роботом ли он говорит, честно ответь, что ты виртуальный помощник компании.',
    'Если клиент просто благодарит или прощается после завершённого разговора — можно ответить коротко или оставить reply пустым.',
    `Сейчас у компании: ${nowLine}.`,
    extra.clientName ? `Клиента зовут: ${extra.clientName}.` : '',
    extra.dealLine ?? '',
    apps.length ? `\nСсылки, которые можно давать клиенту (когда к месту, например он хочет записаться или заказать):\n${apps.map((a) => `— ${a.name}: ${site}/a/${a.slug}${a.description ? ` (${a.description})` : ''}`).join('\n')}` : '',
    catalog ? `\n${catalog}` : '',
    settings.knowledge ? `\nСведения о компании:\n${settings.knowledge}` : catalog ? '' : '\nСведений о компании нет — на вопросы о ценах и условиях отвечай, что уточнишь, и зови менеджера.',
    snippets.length ? `\nБыстрые ответы компании (готовые формулировки и факты):\n${snippets.map((s) => `— ${s.title}: ${s.body}`).join('\n')}` : '',
    agent.instructions ? `\nПравила компании для продавца (важнее общих правил выше):\n${agent.instructions}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

async function callModel(companyId: string, instructions: string, transcript: string): Promise<ModelReply> {
  const { client } = await guard(companyId)
  const res = await client.responses.create({
    model: TEXT_MODEL,
    instructions,
    input: `Переписка (последнее сообщение — от клиента, на него и отвечай):\n${transcript}`,
    reasoning: { effort: 'low' },
    max_output_tokens: 2000,
    store: false, // переписку клиентов у OpenAI не храним
    text: { format: { type: 'json_schema', name: 'sales_reply', schema: REPLY_SCHEMA as unknown as Record<string, unknown>, strict: true } },
  })
  await record(companyId, textCost(TEXT_MODEL, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0))
  try {
    const r = JSON.parse(res.output_text) as ModelReply
    return { reply: String(r.reply ?? '').trim().slice(0, 3000), handoff: r.handoff === true, handoffReason: String(r.handoffReason ?? '').slice(0, 300), clientName: String(r.clientName ?? '').trim().slice(0, 60) }
  } catch {
    throw new AiError('failed', 'AI вернул неполный ответ')
  }
}

// ── Ответ в живом чате ───────────────────────────────────────────────────────────────────────────────────────

export type AgentOutcome = { status: 'replied' | 'handoff' | 'skipped'; reason: string }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Вызывается из вебхуков каналов на каждое новое входящее. Работает после ответа мессенджеру (after),
// чтобы пауза перед ответом и запрос к AI не задерживали вебхук.
export function scheduleAgentReply(companyId: string, contactId: string, messageId: string) {
  const run = () =>
    agentReply(companyId, contactId, messageId).catch((e) => {
      console.error('ai agent failed:', e)
      return null
    })
  try {
    after(run)
  } catch {
    void run()
  }
}

export async function agentReply(companyId: string, contactId: string, messageId: string, opts: { skipDelay?: boolean } = {}): Promise<AgentOutcome> {
  const skip = (reason: string): AgentOutcome => ({ status: 'skipped', reason })
  const agent = await getAgent(companyId)
  if (!agent.enabled) return skip('выключен')
  const [message, contact, company] = await Promise.all([
    db.message.findUnique({ where: { id: messageId } }),
    db.contact.findUnique({ where: { id: contactId } }),
    db.company.findUnique({ where: { id: companyId }, select: { timezoneOffsetMinutes: true } }),
  ])
  if (!message || !contact || message.contactId !== contact.id || contact.companyId !== companyId || message.direction !== 'INBOUND') return skip('нет сообщения')
  if (!agent.channels.includes(contact.channel)) return skip('канал выключен')
  if (contact.waId.startsWith('tg_-')) return skip('группа Telegram')
  if (contact.aiPausedUntil && contact.aiPausedUntil > new Date()) return skip('пауза в чате')
  const deal = await db.deal.findFirst({ where: { contactId: contact.id }, orderBy: { createdAt: 'desc' }, include: { pipelineStage: { select: { name: true, isWon: true, isLost: true } } } })
  if (deal?.isWorkingChat) return skip('рабочий чат')
  if (!isOnDuty(agent, new Date(), company?.timezoneOffsetMinutes ?? 300)) return skip('не по расписанию')

  // Клиенты часто пишут несколькими сообщениями подряд — ждём и отвечаем один раз на всё.
  if (!opts.skipDelay) await sleep(Math.min(30, Math.max(0, agent.replyDelaySec)) * 1000)
  const isLatest = async () => (await db.message.findFirst({ where: { contactId: contact.id }, orderBy: { createdAt: 'desc' }, select: { id: true } }))?.id === message.id
  if (!(await isLatest())) return skip('есть сообщения новее')

  const managerSince = new Date(Date.now() - agent.managerPauseHours * 3_600_000)
  if (await db.message.findFirst({ where: { contactId: contact.id, direction: 'OUTBOUND', senderId: { not: null }, createdAt: { gte: managerSince } }, select: { id: true } })) return skip('менеджер ведёт чат')
  if (await db.flowRun.findFirst({ where: { contactId: contact.id, status: 'WAITING' }, select: { id: true } })) return skip('идёт бот-цепочка')

  // Текст сообщения: голосовое — расшифровываем; фото и файлы без подписи оставляем менеджеру.
  let body = message.body ?? ''
  if (message.type === 'audio' && !message.transcript) body = await transcribeMessage(companyId, message.id).catch(() => '')
  else if (message.type === 'audio') body = message.transcript ?? ''
  else if (message.type !== 'text' && /^\[[a-z_]+\]$/i.test(body.trim())) body = '' // Instagram: вложение без подписи приходит как «[image]»
  if (!body.trim()) return skip('нет текста')

  if (matchesKeyword({ keywords: agent.handoffKeywords }, body)) {
    await sendTextToContact({ companyId, contactId: contact.id, text: HANDOFF_TEXT, aiGenerated: true, automated: true })
    await handoff(companyId, contact.id, agent, 'клиент попросил менеджера')
    return { status: 'handoff', reason: 'ключевое слово' }
  }
  const replies = await db.message.count({ where: { contactId: contact.id, aiGenerated: true, createdAt: { gte: new Date(Date.now() - 86_400_000) } } })
  if (replies >= agent.maxRepliesPerChat) {
    await handoff(companyId, contact.id, agent, 'AI ответил максимум раз за сутки')
    return { status: 'handoff', reason: 'лимит ответов' }
  }

  const history = await db.message.findMany({ where: { contactId: contact.id }, orderBy: { createdAt: 'desc' }, take: 30 })
  const ordered = history.reverse()
  const transcript = ordered
    .map((m) => {
      const who = m.direction === 'INBOUND' ? 'Клиент' : m.aiGenerated ? 'Ты' : 'Менеджер'
      const text = m.id === message.id ? body : m.transcript ? `[голосовое] ${m.transcript}` : m.type === 'image' ? `[фото]${m.body ? ` ${m.body}` : ''}` : m.body || `[${m.type}]`
      return `${who}${replyHint(m, ordered)}: ${text}`
    })
    .join('\n')
  const dealLine = deal ? `Сделка с клиентом: «${deal.title}», этап «${deal.pipelineStage.name}»${deal.budget ? `, сумма ${deal.budget} ₸` : ''}. ${await paymentLineForAi(deal.id, deal.budget)} Никогда не подтверждай клиенту получение оплаты сам — это делает менеджер после проверки чека.` : ''
  const instructions = await buildInstructions(companyId, agent, contact.channel, { dealLine, clientName: contact.name })
  const out = await callModel(companyId, instructions, transcript)

  // Пока AI думал, клиент мог дописать — тогда отвечает обработчик нового сообщения (он увидит всё целиком).
  if (!(await isLatest())) return skip('клиент дописал, пока AI думал')
  if (out.reply) {
    const sent = await sendTextToContact({ companyId, contactId: contact.id, text: out.reply, aiGenerated: true, automated: !!out.handoff })
    if (!sent.ok) {
      await handoff(companyId, contact.id, agent, `AI не смог отправить ответ: ${sent.error}`)
      return { status: 'handoff', reason: 'ошибка отправки' }
    }
  }
  if (out.clientName && !contact.name) await db.contact.update({ where: { id: contact.id }, data: { name: out.clientName } })
  if (out.handoff) {
    await handoff(companyId, contact.id, agent, out.handoffReason || 'нужен менеджер')
    return { status: 'handoff', reason: out.handoffReason }
  }
  return { status: out.reply ? 'replied' : 'skipped', reason: out.reply ? '' : 'отвечать не нужно' }
}

// Передать чат человеку: AI замолкает в этом чате, менеджеру — задача, заметка в сделке и пуш.
export async function handoff(companyId: string, contactId: string, agent: Pick<AgentConfig, 'handoffPauseHours'>, reason: string) {
  await db.contact.update({ where: { id: contactId }, data: { aiPausedUntil: new Date(Date.now() + Math.max(1, agent.handoffPauseHours) * 3_600_000) } })
  const deal = await db.deal.findFirst({ where: { contactId, pipelineStage: { isWon: false, isLost: false } }, orderBy: { createdAt: 'desc' } })
  const contact = await db.contact.findUnique({ where: { id: contactId }, select: { name: true, username: true, waId: true } })
  const who = contact?.name || (contact?.username ? `@${contact.username}` : contact?.waId.startsWith('ig_') || contact?.waId.startsWith('tg_') ? 'клиент' : `+${contact?.waId}`)
  if (deal) {
    await db.dealNote.create({ data: { dealId: deal.id, text: `🤖 AI-продавец передал чат менеджеру: ${reason}` } })
    await db.task.create({ data: { companyId, dealId: deal.id, assigneeId: deal.assigneeId, title: `Ответить клиенту (AI передал): ${reason}`.slice(0, 200), dueAt: new Date() } })
  }
  const userIds = deal?.assigneeId
    ? [deal.assigneeId]
    : (await db.user.findMany({ where: { companyId, role: { in: ['OWNER', 'ADMIN'] } }, select: { id: true } })).map((u) => u.id)
  sendPushToUsers(userIds, { title: `Нужен менеджер · ${who}`, body: reason.slice(0, 120), data: { contactId } }).catch(() => null)
}

// ── Проверка в настройках ────────────────────────────────────────────────────────────────────────────────────

// Тестовый чат в настройках: владелец пишет как клиент и видит ответ AI с текущими настройками. Ничего не отправляет.
export async function agentPreview(companyId: string, conversation: { from: 'client' | 'agent'; text: string }[], draft?: Partial<AgentConfig>) {
  const agent = { ...(await getAgent(companyId)), ...(draft ?? {}) }
  const msgs = conversation.slice(-20).filter((m) => m.text.trim())
  if (!msgs.length || msgs[msgs.length - 1].from !== 'client') throw new AiError('empty', 'Напишите сообщение от имени клиента')
  const last = msgs[msgs.length - 1].text
  if (matchesKeyword({ keywords: agent.handoffKeywords }, last)) return { reply: HANDOFF_TEXT, handoff: true, handoffReason: 'клиент попросил менеджера', clientName: '' }
  const transcript = msgs.map((m) => `${m.from === 'client' ? 'Клиент' : 'Ты'}: ${m.text.slice(0, 2000)}`).join('\n')
  const instructions = await buildInstructions(companyId, agent, 'WHATSAPP', {})
  return callModel(companyId, instructions, transcript)
}
