import OpenAI, { toFile } from 'openai'
import { db } from '@/lib/db'
import { decryptToken, encryptToken } from '@/lib/token-crypto'
import { auth } from '@/lib/auth/server'
import { AiError, TEXT_MODEL, TRANSCRIBE_MODEL, TRANSCRIBE_PER_MINUTE, textCost } from '@/lib/ai'
import { LIMITS, PLAN_SCHEMA, applySetupPlan, normalizePlan, type ApplyReport, type SetupPlan } from '@/lib/ai-setup'
import { defaultPipeline } from '@/lib/pipelines'

// «Созвон» в админке Wabio: менеджер Wabio ведёт звонок с клиентом в Google Meet, браузер шлёт звук кусками,
// здесь — распознавание, разбор разговора и применение собранной CRM к компании клиента.
//
// Платит команда Wabio, а не клиент: отдельный ключ команды (вставляется в админке, запасной вариант —
// переменная WABIO_TEAM_OPENAI_API_KEY в Vercel), только для админки.
// Клиентский AI по-прежнему работает на ключах самих клиентов (lib/ai.ts).

export const CALL_MODEL = process.env.WABIO_TEAM_CALL_MODEL || TEXT_MODEL
const MAX_CHUNK_BYTES = 8 * 1024 * 1024
const MAX_TRANSCRIPT_CHARS = 120_000 // ~2 часа разговора; длиннее — берём хвост

const TEAM_KEY = 'team_openai_key'
const baseURL = () => process.env.WABIO_TEAM_OPENAI_BASE_URL || undefined

// Ключ команды: сначала тот, что вставили в админке (лежит в базе зашифрованным), иначе — переменная Vercel.
async function teamKey(): Promise<{ key: string; source: 'admin' | 'env' } | null> {
  const row = await db.platformSetting.findUnique({ where: { key: TEAM_KEY } })
  if (row) return { key: decryptToken(row.value), source: 'admin' }
  const env = process.env.WABIO_TEAM_OPENAI_API_KEY
  return env ? { key: env, source: 'env' } : null
}

export async function teamOpenai(): Promise<OpenAI> {
  const k = await teamKey()
  if (!k) throw new AiError('not_configured', 'Ключ OpenAI команды Wabio не задан: вставьте его в «Админка → Созвоны с AI»')
  return new OpenAI({ apiKey: k.key, baseURL: baseURL(), maxRetries: 1 })
}

export type TeamKeyStatus = { configured: boolean; last4: string | null; source: 'admin' | 'env' | null; updatedBy: string | null }

export async function teamKeyStatus(): Promise<TeamKeyStatus> {
  const k = await teamKey()
  if (!k) return { configured: false, last4: null, source: null, updatedBy: null }
  const row = k.source === 'admin' ? await db.platformSetting.findUnique({ where: { key: TEAM_KEY }, select: { updatedBy: true } }) : null
  return { configured: true, last4: k.key.slice(-4), source: k.source, updatedBy: row?.updatedBy ?? null }
}

// Сохранить ключ команды из админки (проверяем у OpenAI бесплатным списком моделей) или удалить его.
export async function setTeamApiKey(apiKey: string | null, by: string) {
  if (!apiKey) {
    await db.platformSetting.deleteMany({ where: { key: TEAM_KEY } })
    return { ok: true as const }
  }
  const key = apiKey.trim()
  if (!/^sk-[A-Za-z0-9_\-]{20,}$/.test(key)) return { ok: false as const, message: 'Это не похоже на ключ OpenAI (он начинается с sk-)' }
  try {
    await new OpenAI({ apiKey: key, baseURL: baseURL(), maxRetries: 0, timeout: 15_000 }).models.list()
  } catch (e) {
    const status = e instanceof OpenAI.APIError ? e.status : undefined
    return { ok: false as const, message: status === 401 ? 'OpenAI не принял ключ: проверьте, что он скопирован целиком и не отозван' : 'Не удалось проверить ключ у OpenAI, попробуйте позже' }
  }
  const value = encryptToken(key)
  await db.platformSetting.upsert({ where: { key: TEAM_KEY }, update: { value, updatedBy: by }, create: { key: TEAM_KEY, value, updatedBy: by } })
  return { ok: true as const }
}

export const canManageTeamKey = (role: string) => role === 'OWNER' || role === 'ADMIN'

// Только сотрудники Wabio (PlatformUser) — та же проверка, что у остальной админки.
export async function requirePlatformUser() {
  const { data: session } = await auth.getSession()
  const email = session?.user?.email
  if (!email) return null
  return db.platformUser.findUnique({ where: { email } })
}

async function addCost(callId: string, usd: number) {
  if (usd > 0) await db.salesCall.update({ where: { id: callId }, data: { costUsd: { increment: usd } } })
}

export type Speaker = 'client' | 'team' | 'note'

// Кусок звука (~20 с, webm/opus из MediaRecorder) → текст. Тишину браузер не присылает, но на всякий случай
// пустой ответ модели не сохраняем.
export async function transcribeChunk(callId: string, bytes: Buffer, mime: string, speaker: Speaker, offsetMs: number, seconds: number) {
  if (bytes.length > MAX_CHUNK_BYTES) throw new AiError('unsupported', 'Кусок записи слишком большой')
  const type = mime.split(';')[0].trim() || 'audio/webm'
  const file = await toFile(bytes, `chunk.${type.includes('ogg') ? 'ogg' : 'webm'}`, { type })
  const res = await (await teamOpenai()).audio.transcriptions.create({
    file,
    model: TRANSCRIBE_MODEL,
    // Подсказка распознаванию: о чём разговор и какие слова будут звучать.
    prompt: 'Созвон отдела продаж Wabio с владельцем бизнеса в Казахстане. Говорят по-русски, иногда по-казахски. Wabio, CRM, WhatsApp, Instagram, Telegram, Kaspi, воронка, сделка, менеджер, рассылка.',
  })
  const usage = res.usage
  const secs = usage && usage.type === 'duration' ? usage.seconds : seconds
  await addCost(callId, (Math.max(1, secs) / 60) * (TRANSCRIBE_PER_MINUTE[TRANSCRIBE_MODEL] ?? 0.006))
  const text = (res.text ?? '').trim()
  if (!text || isNoise(text)) return null
  return db.salesCallChunk.create({ data: { callId, speaker, offsetMs, text: text.slice(0, 8000) } })
}

// Модели распознавания на тишине и шуме иногда «слышат» дежурные фразы — такие куски выбрасываем.
function isNoise(text: string) {
  const t = text.toLowerCase().replace(/[.!?…,\s]+/g, ' ').trim()
  return t.length < 2 || /^(продолжение следует|субтитры|спасибо за просмотр|редактор субтитров|thank you|thanks for watching)( .*)?$/.test(t)
}

const LABEL: Record<string, string> = { client: 'Клиент', team: 'Wabio', note: 'Заметка' }
const clock = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

export async function transcriptText(callId: string) {
  const chunks = await db.salesCallChunk.findMany({ where: { callId }, orderBy: [{ offsetMs: 'asc' }, { createdAt: 'asc' }] })
  return chunks.map((c) => `[${clock(c.offsetMs)}] ${LABEL[c.speaker] ?? c.speaker}: ${c.text}`).join('\n')
}

export type CallBrief = {
  company: { name: string; niche: string; city: string; teamSize: string; channels: string[] }
  pains: string[]
  currentProcess: string
  requirements: string[]
  objections: string[]
  askNext: string[]
  nextSteps: string[]
  knowledge: string
  tz: string
  plan: SetupPlan
}

const list = (description: string) => ({ type: 'array', description, items: { type: 'string' } })
const BRIEF_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['company', 'pains', 'currentProcess', 'requirements', 'objections', 'askNext', 'nextSteps', 'knowledge', 'tz', 'plan'],
  properties: {
    company: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'niche', 'city', 'teamSize', 'channels'],
      properties: {
        name: { type: 'string', description: 'Название бизнеса клиента, если прозвучало; иначе пусто' },
        niche: { type: 'string', description: 'Чем занимается бизнес, 3–8 слов' },
        city: { type: 'string' },
        teamSize: { type: 'string', description: 'Сколько людей работает с клиентами, как сказал клиент' },
        channels: list('Откуда приходят клиенты и где идёт переписка: WhatsApp, Instagram, Kaspi, сайт, звонки…'),
      },
    },
    pains: list('Боли клиента его словами, коротко, самые важные первыми'),
    currentProcess: { type: 'string', description: 'Как сейчас идут продажи: от заявки до оплаты, кто что делает, где теряются клиенты' },
    requirements: list('Что клиент хочет от CRM — пункты ТЗ, проверяемые'),
    objections: list('Сомнения и возражения клиента'),
    askNext: list('2–5 вопросов, которые менеджеру Wabio стоит задать дальше, чтобы закрыть пробелы в ТЗ'),
    nextSteps: list('Договорённости и следующие шаги, если прозвучали'),
    knowledge: { type: 'string', description: 'Факты для AI-продавца клиента: услуги, цены, адрес, график, доставка, оплата — только то, что прозвучало. До 2000 символов' },
    tz: { type: 'string', description: 'Техническое задание на внедрение Wabio для этого клиента: разделы «Задача», «Как сейчас», «Что настроить» (воронка, поля, каналы, автоматизации, рассылки, интеграции), «Открытые вопросы». Простой текст с маркерами «— »' },
    plan: PLAN_SCHEMA,
  },
} as const

// Разбор всего разговора на данный момент. live — быстрый проход во время звонка, final — внимательный в конце.
export async function analyzeCall(callId: string, mode: 'live' | 'final') {
  const transcript = await transcriptText(callId)
  if (transcript.length < 80) throw new AiError('empty', 'Пока мало разговора для разбора')
  const text = transcript.length > MAX_TRANSCRIPT_CHARS ? transcript.slice(-MAX_TRANSCRIPT_CHARS) : transcript

  const instructions = [
    'Ты помогаешь менеджеру продаж Wabio во время созвона с владельцем бизнеса в Казахстане.',
    'Wabio — CRM для продаж в WhatsApp, Instagram и Telegram: общий инбокс, сделки и воронки, поля сделки, теги, быстрые ответы, рассылки по шаблонам WhatsApp, боты и автоматизации, AI-продавец, каталог, Kaspi Магазин, документы (КП, счёт, договор, акт), аналитика.',
    'По расшифровке разговора (реплики «Клиент» — это клиент, «Wabio» — наш менеджер; распознавание может ошибаться) заполни бриф на русском.',
    'Пиши только то, что следует из разговора. Чего не было — оставь пустым, не выдумывай цены и условия.',
    'План CRM (plan) — под этот бизнес:',
    `— этапы воронки по порядку (4–${LIMITS.stages - 2} рабочих этапов от первой заявки до оплаты/выполнения), затем ровно один этап kind=won и один kind=lost;`,
    `— до ${LIMITS.dealFields} полей сделки, которые реально нужны менеджерам клиента (SELECT — только с вариантами); не добавляй имя, телефон, сумму и ответственного — они уже есть;`,
    `— до ${LIMITS.tags} тегов; до ${LIMITS.quickReplies} быстрых ответов клиентам этого бизнеса, где неизвестны цены или адрес — заглушка вида [цена].`,
    mode === 'live' ? 'Разговор ещё идёт: план и ТЗ — лучшая версия на текущий момент, в askNext — что важно спросить прямо сейчас.' : 'Разговор закончен: дай итоговую, аккуратную версию.',
  ].join('\n')

  const client = await teamOpenai()
  const res = await client.responses.create({
    model: CALL_MODEL,
    instructions,
    input: `Расшифровка созвона:\n${text}`,
    reasoning: { effort: mode === 'live' ? 'low' : 'medium' },
    max_output_tokens: 12_000,
    store: false, // разговоры клиентов у OpenAI не храним
    text: { format: { type: 'json_schema', name: 'sales_call_brief', schema: BRIEF_SCHEMA as unknown as Record<string, unknown>, strict: true } },
  })
  await addCost(callId, textCost(CALL_MODEL, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0))
  let brief: CallBrief
  try {
    const raw = JSON.parse(res.output_text)
    brief = { ...raw, plan: normalizePlan(raw.plan) }
  } catch {
    throw new AiError('failed', 'AI вернул неполный разбор, попробуйте ещё раз')
  }
  await db.salesCall.update({ where: { id: callId }, data: { brief: brief as object, analyzedAt: new Date(), analyzedLen: transcript.length } })
  return brief
}

export type ApplyParts = { stages: boolean; dealFields: boolean; tags: boolean; quickReplies: boolean; knowledge: boolean }

// Применить план к компании клиента. Этапы: если в основной воронке ещё нет сделок — заменяем её этапы
// (у нового клиента это стандартная пустая воронка), иначе создаём рядом новую воронку.
export async function applyCall(callId: string, parts: ApplyParts): Promise<ApplyReport & { knowledge: boolean }> {
  const call = await db.salesCall.findUnique({ where: { id: callId } })
  if (!call) throw new AiError('not_found', 'Созвон не найден')
  if (!call.companyId) throw new AiError('unsupported', 'Сначала выберите компанию клиента')
  const brief = call.brief as unknown as CallBrief | null
  if (!brief?.plan) throw new AiError('empty', 'Сначала разберите созвон')
  const companyId = call.companyId

  let report: ApplyReport
  const base = await defaultPipeline(companyId)
  try {
    report = await applySetupPlan(companyId, brief.plan, parts, { pipelineId: base.id })
  } catch (e) {
    if (!(e instanceof AiError) || e.code !== 'unsupported') throw e
    report = await applySetupPlan(companyId, brief.plan, parts, { newName: brief.plan.pipelineName })
  }
  if (report.stagesMode === 'replaced' && brief.plan.pipelineName) {
    await db.pipeline.update({ where: { id: base.id }, data: { name: brief.plan.pipelineName } })
    report.pipelineName = brief.plan.pipelineName
  }

  // Знания для AI-продавца дописываем к тому, что компания уже рассказала, а не затираем.
  let knowledge = false
  const facts = (brief.knowledge ?? '').trim()
  if (parts.knowledge && facts) {
    const current = await db.aiSettings.findUnique({ where: { companyId }, select: { knowledge: true } })
    const merged = [current?.knowledge?.trim(), facts].filter(Boolean).join('\n\n').slice(0, 4000)
    await db.aiSettings.upsert({ where: { companyId }, update: { knowledge: merged }, create: { companyId, knowledge: merged } })
    knowledge = true
  }
  await db.salesCall.update({ where: { id: callId }, data: { status: 'applied', appliedAt: new Date() } })
  return { ...report, knowledge }
}

export function callErrorResponse(e: unknown) {
  if (e instanceof OpenAI.APIError && (e.status === 401 || e.status === 429)) {
    return Response.json({ error: 'provider_error', message: e.status === 401 ? 'OpenAI не принял ключ команды Wabio: замените его в «Админка → Созвоны с AI»' : 'OpenAI ограничил запросы: лимит или баланс ключа команды Wabio' }, { status: 409 })
  }
  if (e instanceof AiError) {
    const status = e.code === 'not_found' ? 404 : e.code === 'not_configured' ? 503 : e.code === 'failed' ? 502 : 409
    return Response.json({ error: e.code, message: e.message }, { status })
  }
  console.error('sales call AI failed:', e)
  return Response.json({ error: 'failed', message: 'AI временно недоступен, попробуйте ещё раз' }, { status: 502 })
}
