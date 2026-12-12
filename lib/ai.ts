import OpenAI, { toFile } from 'openai'
import { db } from '@/lib/db'
import { openMessageMedia } from '@/lib/media-source'
import { decryptToken, encryptToken } from '@/lib/token-crypto'
import { catalogForPrompt } from '@/lib/catalog'
import { paymentLineForAi } from '@/lib/pipelines'
import { replyHint } from '@/lib/chat-messages'

// AI в CRM на OpenAI: черновик ответа клиенту, сводка переписки, расшифровка голосовых.
// Модели меняются переменными окружения; по умолчанию — проверенные на 23.11.2026:
//  OPENAI_MODEL            — текст (черновики, сводки), gpt-6.2-sol ($2 / $10 за 1M токенов);
//  OPENAI_TRANSCRIBE_MODEL — голосовые, gpt-transcribe ($0.0045 за минуту).
// Модель Wabio: AI работает на ключе OpenAI компании (AiSettings.apiKey), клиент платит OpenAI сам.
// Платформенный ключ (OPENAI_API_KEY) не задан; если его когда-нибудь добавить — запросы без своего ключа
// пойдут через него с месячным лимитом AiSettings.monthlyLimitUsd, учёт в AiUsage.
export const TEXT_MODEL = process.env.OPENAI_MODEL || 'gpt-6.2-sol'
export const TRANSCRIBE_MODEL = process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-transcribe'

// USD за 1M токенов [вход, выход]; неизвестная модель считается по самой дорогой из списка.
const TEXT_PRICES: Record<string, [number, number]> = {
  'gpt-6.2-sol': [2, 10],
  'gpt-6.2-astra': [8, 40],
  'gpt-6-luna': [0.1, 0.5],
  'gpt-5.6-sol': [4, 20],
  'gpt-5.6-terra': [2, 12],
  'gpt-5.6-luna': [0.2, 1.2],
}
export const TRANSCRIBE_PER_MINUTE: Record<string, number> = { 'gpt-transcribe': 0.0045, 'gpt-4o-mini-transcribe': 0.003, 'gpt-4o-transcribe': 0.006, 'whisper-1': 0.006 }

export class AiError extends Error {
  constructor(public code: 'not_configured' | 'disabled' | 'budget_exceeded' | 'not_found' | 'unsupported' | 'empty' | 'failed', message: string) {
    super(message)
  }
}

let platformClient: OpenAI | null = null
function platformOpenai(): OpenAI {
  if (!process.env.OPENAI_API_KEY) throw new AiError('not_configured', 'Подключите ключ OpenAI компании в «Настройки → AI-помощник» — AI работает на вашем ключе')
  return (platformClient ??= new OpenAI())
}

const month = (d = new Date()) => d.toISOString().slice(0, 7)

export async function getAiSettings(companyId: string) {
  return (await db.aiSettings.findUnique({ where: { companyId } })) ?? { companyId, enabled: true, knowledge: '', tone: 'business', monthlyLimitUsd: 10, apiKey: null, apiKeyLast4: null, autoFill: false }
}

export async function getAiUsage(companyId: string) {
  const u = await db.aiUsage.findUnique({ where: { companyId_month: { companyId, month: month() } } })
  return { costUsd: u?.costUsd ?? 0, requests: u?.requests ?? 0 }
}

// Проверка перед запросом: AI включён, и чей ключ используем. Наш месячный лимит действует только на наш ключ.
export async function guard(companyId: string) {
  const settings = await getAiSettings(companyId)
  if (!settings.enabled) throw new AiError('disabled', 'AI выключен в настройках компании')
  if (settings.apiKey) return { settings, client: new OpenAI({ apiKey: decryptToken(settings.apiKey) }), ownKey: true }
  const usage = await getAiUsage(companyId)
  if (usage.costUsd >= settings.monthlyLimitUsd) throw new AiError('budget_exceeded', 'Месячный лимит AI исчерпан — он обновится 1-го числа. Можно подключить свой ключ OpenAI в настройках AI.')
  return { settings, client: platformOpenai(), ownKey: false }
}

// Клиент без проверки лимита — чтобы забрать результат уже запущенного фонового запроса (его стоимость учтём по факту).
export async function aiClient(companyId: string) {
  const settings = await getAiSettings(companyId)
  return settings.apiKey ? new OpenAI({ apiKey: decryptToken(settings.apiKey) }) : platformOpenai()
}

// Сохранить или удалить ключ OpenAI компании. Ключ проверяется запросом списка моделей (бесплатно) до сохранения.
export async function setCompanyApiKey(companyId: string, apiKey: string | null) {
  if (!apiKey) {
    await db.aiSettings.upsert({ where: { companyId }, update: { apiKey: null, apiKeyLast4: null }, create: { companyId } })
    return { ok: true as const }
  }
  const key = apiKey.trim()
  if (!/^sk-[A-Za-z0-9_\-]{20,}$/.test(key)) return { ok: false as const, message: 'Это не похоже на ключ OpenAI (он начинается с sk-)' }
  try {
    await new OpenAI({ apiKey: key, maxRetries: 0, timeout: 15_000 }).models.list()
  } catch (e) {
    const status = e instanceof OpenAI.APIError ? e.status : undefined
    return { ok: false as const, message: status === 401 ? 'OpenAI не принял ключ: проверьте, что он скопирован целиком и не отозван' : 'Не удалось проверить ключ у OpenAI, попробуйте позже' }
  }
  const data = { apiKey: encryptToken(key), apiKeyLast4: key.slice(-4) }
  await db.aiSettings.upsert({ where: { companyId }, update: data, create: { companyId, ...data } })
  return { ok: true as const }
}

export async function record(companyId: string, costUsd: number) {
  await db.aiUsage.upsert({
    where: { companyId_month: { companyId, month: month() } },
    update: { costUsd: { increment: costUsd }, requests: { increment: 1 } },
    create: { companyId, month: month(), costUsd, requests: 1 },
  })
}

export function textCost(model: string, inputTokens: number, outputTokens: number) {
  const [inp, out] = TEXT_PRICES[model] ?? [8, 40]
  return (inputTokens * inp + outputTokens * out) / 1_000_000
}

const TONES: Record<string, string> = {
  business: 'Деловой: вежливо и по делу.',
  friendly: 'Дружелюбный: тепло и просто, как коллега.',
  brief: 'Краткий: только суть, без вступлений.',
}

// Переписка и сделка, которые видит AI. Берём последние 40 сообщений: этого хватает для контекста и держит цену запроса низкой.
async function chatContext(companyId: string, contactId: string) {
  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== companyId) throw new AiError('not_found', 'Чат не найден')
  const [company, deal, messages] = await Promise.all([
    db.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    db.deal.findFirst({ where: { contactId }, orderBy: { createdAt: 'desc' }, include: { pipelineStage: { select: { name: true } } } }),
    db.message.findMany({ where: { contactId }, orderBy: { createdAt: 'desc' }, take: 40 }),
  ])
  if (messages.length === 0) throw new AiError('empty', 'В чате ещё нет сообщений')
  const ordered = messages.reverse()
  const lines = ordered.map((m) => {
    const who = m.direction === 'INBOUND' ? 'Клиент' : 'Менеджер'
    const text = m.transcript ? `[голосовое] ${m.transcript}` : m.type === 'image' ? `[фото]${m.body ? ` ${m.body}` : ''}` : m.body ? m.body : `[${m.type}]`
    return `${m.createdAt.toISOString().slice(0, 16).replace('T', ' ')} ${who}${replyHint(m, ordered)}: ${text}`
  })
  const dealLine = deal ? `Сделка: «${deal.title}», этап «${deal.pipelineStage.name}»${deal.budget ? `, бюджет ${deal.budget} ₸` : ''}. ${await paymentLineForAi(deal.id, deal.budget)}` : 'Сделки по клиенту нет.'
  return {
    companyName: company?.name ?? 'компания',
    clientName: contact.name || 'клиент',
    channel: contact.channel,
    header: `Клиент: ${contact.name || 'без имени'} (канал ${contact.channel}). ${dealLine}`,
    transcript: lines.join('\n'),
  }
}

async function generate(companyId: string, client: OpenAI, instructions: string, input: string, maxOutputTokens: number) {
  const res = await client.responses.create({
    model: TEXT_MODEL,
    instructions,
    input,
    reasoning: { effort: 'low' },
    max_output_tokens: maxOutputTokens,
    store: false, // переписку клиентов на стороне OpenAI не сохраняем
  })
  await record(companyId, textCost(TEXT_MODEL, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0))
  const text = res.output_text?.trim()
  if (!text) throw new AiError('failed', 'AI не смог ответить, попробуйте ещё раз')
  return text
}

// Черновик ответа: сотрудник правит его и отправляет сам — AI клиенту никогда не пишет.
export async function draftReply(companyId: string, contactId: string) {
  const { settings, client } = await guard(companyId)
  const ctx = await chatContext(companyId, contactId)
  const [snippets, catalog] = await Promise.all([db.snippet.findMany({ where: { companyId }, take: 30, select: { title: true, body: true } }), catalogForPrompt(companyId)])
  const instructions = [
    `Ты помогаешь менеджеру компании «${ctx.companyName}» отвечать клиентам в ${ctx.channel}.`,
    'Напиши ОДИН следующий ответ менеджера клиенту на основе переписки. Отвечай на языке клиента (русский или казахский).',
    `Тон: ${TONES[settings.tone] ?? TONES.business}`,
    'Не выдумывай цены, сроки, наличие и условия: бери их только из каталога, сведений о компании и быстрых ответов ниже. Если нужных данных нет — вежливо уточни у клиента или пообещай уточнить.',
    catalog ? `\n${catalog}` : '',
    'Пиши как живой человек в мессенджере: коротко, без markdown, без подписи. Верни только текст сообщения.',
    settings.knowledge ? `\nСведения о компании:\n${settings.knowledge}` : '',
    snippets.length ? `\nБыстрые ответы компании:\n${snippets.map((s) => `— ${s.title}: ${s.body}`).join('\n')}` : '',
  ].join('\n')
  return generate(companyId, client, instructions, `${ctx.header}\n\nПереписка:\n${ctx.transcript}`, 2000)
}

// Сводка для менеджера: что хочет клиент, на чём остановились, что сделать дальше.
export async function summarizeChat(companyId: string, contactId: string) {
  const { settings, client } = await guard(companyId)
  const ctx = await chatContext(companyId, contactId)
  const instructions = [
    `Ты аналитик отдела продаж компании «${ctx.companyName}». Прочитай переписку и дай менеджеру короткую сводку на русском.`,
    'Формат — ровно четыре строки, каждая начинается с метки:',
    'Что хочет клиент: …',
    'На чём остановились: …',
    'Следующий шаг: … (конкретное действие менеджера)',
    'Риски: … (или «нет»)',
    'Про оплату пиши только то, что сказано в строке «Оплаты по сделке»: слова клиента «оплатил» и присланный чек — ещё не подтверждённая оплата.',
    'Без markdown и лишних слов. Опирайся только на переписку.',
    settings.knowledge ? `\nСведения о компании (для контекста):\n${settings.knowledge}` : '',
  ].join('\n')
  return generate(companyId, client, instructions, `${ctx.header}\n\nПереписка:\n${ctx.transcript}`, 1500)
}

const AUDIO_EXT: Record<string, string> = { 'audio/ogg': 'ogg', 'audio/opus': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'm4a', 'audio/x-m4a': 'm4a', 'audio/wav': 'wav', 'audio/webm': 'webm', 'video/mp4': 'mp4' }
const MAX_AUDIO_BYTES = 24 * 1024 * 1024

// Расшифровка голосового сообщения. Результат сохраняется в Message.transcript и показывается под сообщением.
export async function transcribeMessage(companyId: string, messageId: string) {
  const message = await db.message.findUnique({ where: { id: messageId } })
  if (!message || message.companyId !== companyId) throw new AiError('not_found', 'Сообщение не найдено')
  if (message.transcript) return message.transcript
  if (message.type !== 'audio') throw new AiError('unsupported', 'Расшифровать можно только голосовое или аудио')
  const { client } = await guard(companyId)

  const media = await openMessageMedia(message)
  if (!media.ok) throw new AiError('failed', 'Не удалось получить файл у мессенджера')
  const bytes = Buffer.from(await media.res.arrayBuffer())
  if (bytes.length > MAX_AUDIO_BYTES) throw new AiError('unsupported', 'Файл слишком большой для расшифровки')
  const mime = media.mime.split(';')[0].trim()
  const file = await toFile(bytes, `voice.${AUDIO_EXT[mime] ?? 'ogg'}`, { type: mime })

  const res = await client.audio.transcriptions.create({ file, model: TRANSCRIBE_MODEL })
  const usage = res.usage
  const seconds = usage && usage.type === 'duration' ? usage.seconds : Math.max(1, bytes.length / 4000) // ~32 кбит/с у голосовых
  await record(companyId, (seconds / 60) * (TRANSCRIBE_PER_MINUTE[TRANSCRIBE_MODEL] ?? 0.006))

  const text = res.text?.trim() || '(без речи)'
  await db.message.update({ where: { id: messageId }, data: { transcript: text } })
  return text
}

export function aiErrorResponse(e: unknown) {
  // Ключ клиента отозван или кончились деньги на его счёте OpenAI — говорим об этом прямо.
  if (e instanceof OpenAI.APIError && (e.status === 401 || e.status === 429)) {
    return Response.json({ error: 'provider_error', message: e.status === 401 ? 'OpenAI не принял ключ — проверьте ключ в настройках AI' : 'OpenAI ограничил запросы (лимит или баланс ключа) — попробуйте позже' }, { status: 409 })
  }
  if (e instanceof AiError) {
    const status = e.code === 'not_found' ? 404 : e.code === 'not_configured' ? 503 : e.code === 'failed' ? 502 : 409
    return Response.json({ error: e.code, message: e.message }, { status })
  }
  console.error('AI request failed:', e)
  return Response.json({ error: 'failed', message: 'AI временно недоступен, попробуйте позже' }, { status: 502 })
}
