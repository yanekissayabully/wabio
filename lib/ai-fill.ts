import OpenAI from 'openai'
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { AiError, TEXT_MODEL, guard, record, textCost } from '@/lib/ai'
import { withActorName } from '@/lib/activity-log'
import { normalizeFieldValue, visibleInPipeline } from '@/lib/custom-fields'

// AI-заполнение карточки по переписке: что клиент сказал в чате (сумма, адрес, дата, способ оплаты, ответы на
// доп. поля компании), то AI раскладывает по полям сделки и контакта.
//  • вручную — кнопка «Заполнить из переписки» в карточке сделки: AI предлагает, менеджер отмечает и применяет;
//  • автоматически — если в «Настройки → AI-помощник» включено автозаполнение: крон раз в 10 минут проходит по
//    чатам, где клиент написал и затих, и заполняет ТОЛЬКО пустые поля. То, что вписал человек, AI не меняет.
// Работает на ключе OpenAI компании (lib/ai.ts → guard), как и весь остальной AI в CRM.

// Задача простая (найти факты и разложить по полям) — берём дешёвую модель; если её нет у ключа, откатываемся на основную.
const FILL_MODEL = process.env.OPENAI_FILL_MODEL || 'gpt-6-luna'
const MAX_MESSAGES = 50
export const AI_ACTOR = 'AI-автозаполнение'

type FieldType = 'TEXT' | 'NUMBER' | 'DATE' | 'DATETIME' | 'SELECT' | 'BOOLEAN' | 'PHONE' | 'TIME'
type FieldDef = { key: string; target: 'deal' | 'contact'; label: string; type: FieldType; options?: string[]; hint?: string; current: string | null }

export type FillSuggestion = { key: string; target: 'deal' | 'contact'; label: string; type: FieldType; current: string | null; value: string; quote: string }

const STANDARD: { key: string; label: string; type: FieldType; options?: string[]; hint: string }[] = [
  { key: 'deal.budget', label: 'Сумма сделки, ₸', type: 'NUMBER', hint: 'итоговая сумма заказа в тенге, о которой договорились (не цена одной позиции, если позиций несколько)' },
  { key: 'deal.preorderAt', label: 'Дата и время предзаказа / записи / визита', type: 'DATETIME', hint: 'когда клиент придёт, заберёт или когда нужно выполнить заказ' },
  { key: 'deal.paymentMethod', label: 'Способ оплаты', type: 'SELECT', options: ['KASPI_TRANSFER', 'KASPI_QR', 'CASH', 'CARD', 'BANK_TRANSFER'], hint: 'KASPI_TRANSFER — перевод на Kaspi по номеру; KASPI_QR — Kaspi QR или ссылка на оплату; CASH — наличные (курьеру, при самовывозе); CARD — картой через терминал; BANK_TRANSFER — безнал по счёту на юрлицо/ИП' },
  { key: 'deal.deliveryAddress', label: 'Адрес доставки', type: 'TEXT', hint: 'город, улица, дом, квартира — как написал клиент' },
  { key: 'deal.deliveryMethod', label: 'Способ доставки', type: 'SELECT', options: ['OWN_DELIVERY', 'YANDEX', 'JET_LOGISTIC', 'TRANSPORT_COMPANY'], hint: 'OWN_DELIVERY — своя доставка/курьер компании; YANDEX — Яндекс Доставка; JET_LOGISTIC — JetLogistic; TRANSPORT_COMPANY — транспортная компания в другой город' },
  { key: 'contact.name', label: 'Имя клиента', type: 'TEXT', hint: 'только если клиент сам представился или назвал имя для заказа; без фамилии, если её не называли' },
]

const almaty = (d: Date) => new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Almaty', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' }).format(d)

// Сделка, её контакт, поля компании и переписка — всё, что нужно и для подсказок, и для записи.
async function loadDeal(companyId: string, dealId: string) {
  const deal = await db.deal.findUnique({
    where: { id: dealId },
    include: {
      company: { select: { name: true } },
      pipelineStage: { select: { pipelineId: true } },
      contact: { include: { customValues: true } },
      customValues: true,
      _count: { select: { items: true } },
    },
  })
  if (!deal || deal.companyId !== companyId) throw new AiError('not_found', 'Сделка не найдена')
  const [dealFields, contactFields] = await Promise.all([
    db.dealCustomField.findMany({ where: { companyId }, orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] }),
    db.contactCustomField.findMany({ where: { companyId }, orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] }),
  ])

  const std: Record<string, string | null> = {
    'deal.budget': deal.budget != null ? String(deal.budget) : null,
    'deal.preorderAt': deal.preorderAt ? deal.preorderAt.toISOString().slice(0, 16) : null,
    'deal.paymentMethod': deal.paymentMethod,
    'deal.deliveryAddress': deal.deliveryAddress,
    'deal.deliveryMethod': deal.deliveryMethod,
    'contact.name': deal.contact.name,
  }
  const defs: FieldDef[] = STANDARD
    // Сумма сделки с товарами считается из позиций — её не трогаем.
    .filter((f) => !(f.key === 'deal.budget' && deal._count.items > 0))
    .map((f) => ({ ...f, target: f.key.startsWith('contact.') ? 'contact' : 'deal', current: std[f.key] ?? null }))
  const value = (list: { fieldId: string; value: string | null }[], id: string) => list.find((v) => v.fieldId === id)?.value?.trim() || null
  // Поля другой воронки в этой сделке не показываются — и AI их не заполняет.
  for (const f of dealFields.filter((x) => visibleInPipeline(x.pipelineIds, deal.pipelineStage.pipelineId))) defs.push({ key: `df:${f.id}`, target: 'deal', label: f.name, type: f.type, options: f.type === 'SELECT' ? f.options : undefined, hint: f.description ?? undefined, current: value(deal.customValues, f.id) })
  for (const f of contactFields) defs.push({ key: `cf:${f.id}`, target: 'contact', label: f.name, type: f.type, options: f.type === 'SELECT' ? f.options : undefined, hint: f.description ?? undefined, current: value(deal.contact.customValues, f.id) })
  return { deal, defs }
}

// Значение от AI (или от менеджера при применении) → то, что можно записать в поле; null — не подходит.
function normalize(def: FieldDef, raw: string): string | null {
  const v = String(raw ?? '').trim()
  if (!v) return null
  // Доп. поля компании — общие правила типов (lib/custom-fields.ts); ниже — стандартные поля сделки.
  if (def.key.startsWith('df:') || def.key.startsWith('cf:')) return normalizeFieldValue(def.type, v, def.options)
  switch (def.type) {
    case 'NUMBER': {
      const n = Number(v.replace(/[\s ₸]/g, '').replace(',', '.'))
      if (!Number.isFinite(n) || n < 0 || n > 100_000_000_000) return null
      return def.key === 'deal.budget' ? String(Math.round(n)) : String(n)
    }
    case 'DATE': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) return null
      return v
    }
    case 'DATETIME': {
      const m = v.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/)
      if (!m || Number.isNaN(Date.parse(`${m[1]}T${m[2]}:00Z`))) return null
      return `${m[1]}T${m[2]}`
    }
    case 'SELECT':
      return def.options?.find((o) => o.trim().toLowerCase() === v.toLowerCase()) ?? null
    default:
      return v.replace(/\s+/g, ' ').slice(0, 300)
  }
}

function buildPrompt(companyName: string, defs: FieldDef[]) {
  const fieldLines = defs.map((f) => {
    const parts = [`- ${f.key} | ${f.label} | ${f.type}`]
    if (f.options?.length) parts.push(`варианты: ${f.options.join(' / ')}`)
    if (f.hint) parts.push(`подсказка: ${f.hint}`)
    parts.push(`сейчас: ${f.current ?? 'пусто'}`)
    return parts.join(' | ')
  })
  return [
    `Ты заполняешь карточку клиента в CRM компании «${companyName}» по переписке менеджера с клиентом.`,
    `Сейчас ${almaty(new Date())} (время Алматы). Относительные даты («завтра», «в субботу») считай от даты сообщения, в котором их назвали.`,
    'Правила:',
    '— Бери только то, что прямо есть в переписке: клиент сказал сам или подтвердил предложение менеджера. Не угадывай и не додумывай. Нет данных — не включай поле.',
    '— Если поле уже заполнено и в переписке то же самое — не включай его. Если в переписке есть более новое и другое значение — включи.',
    '— Формат value: NUMBER — только число, без пробелов и валюты; DATE — ГГГГ-ММ-ДД; DATETIME — ГГГГ-ММ-ДДTчч:мм; SELECT — ровно один вариант из списка, слово в слово; TEXT — коротко, до 200 символов, на языке переписки; BOOLEAN — true или false; PHONE — номер с кодом страны, например +77001234567; TIME — ЧЧ:ММ или интервал ЧЧ:ММ–ЧЧ:ММ.',
    '— quote — дословный короткий фрагмент сообщения (до 120 символов), из которого взято значение.',
    '',
    'Поля карточки (ключ | название | тип | …):',
    ...fieldLines,
  ].join('\n')
}

async function callModel(companyId: string, client: OpenAI, instructions: string, input: string, keys: string[]) {
  const schema = {
    type: 'object',
    additionalProperties: false,
    required: ['items'],
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['key', 'value', 'quote'],
          properties: { key: { type: 'string', enum: keys }, value: { type: 'string' }, quote: { type: 'string' } },
        },
      },
    },
  }
  const run = (model: string) =>
    client.responses.create({
      model,
      instructions,
      input,
      max_output_tokens: 3000,
      text: { format: { type: 'json_schema', name: 'card_fill', schema, strict: true } },
      store: false, // переписку клиентов на стороне OpenAI не сохраняем
    })
  let model = FILL_MODEL
  let res
  try {
    res = await run(model)
  } catch (e) {
    // У ключа нет дешёвой модели (или её убрали) — повторяем на основной.
    if (!(e instanceof OpenAI.APIError) || (e.status !== 404 && e.status !== 400) || model === TEXT_MODEL) throw e
    model = TEXT_MODEL
    res = await run(model)
  }
  await record(companyId, textCost(model, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0))
  try {
    const parsed = JSON.parse(res.output_text || '{}') as { items?: { key: string; value: string; quote: string }[] }
    return Array.isArray(parsed.items) ? parsed.items : []
  } catch {
    throw new AiError('failed', 'AI вернул непонятный ответ, попробуйте ещё раз')
  }
}

// Подсказки для карточки. onlyEmpty — только пустые поля (так работает автозаполнение).
export async function suggestFill(companyId: string, dealId: string, opts: { onlyEmpty?: boolean } = {}) {
  const { client } = await guard(companyId)
  const { deal, defs: allDefs } = await loadDeal(companyId, dealId)
  const defs = opts.onlyEmpty ? allDefs.filter((d) => d.current == null) : allDefs
  if (!defs.length) return { suggestions: [] as FillSuggestion[], deal }

  const messages = await db.message.findMany({
    where: { contactId: deal.contactId },
    orderBy: { createdAt: 'desc' },
    take: MAX_MESSAGES,
    select: { direction: true, body: true, transcript: true, type: true, createdAt: true },
  })
  if (!messages.some((m) => m.direction === 'INBOUND')) return { suggestions: [], deal }
  const transcript = messages
    .reverse()
    .map((m) => `${almaty(m.createdAt)} ${m.direction === 'INBOUND' ? 'Клиент' : 'Менеджер'}: ${m.transcript ? `[голосовое] ${m.transcript}` : m.body || `[${m.type}]`}`)
    .join('\n')

  const items = await callModel(companyId, client, buildPrompt(deal.company.name, defs), `Переписка:\n${transcript}`, defs.map((d) => d.key))
  const byKey = new Map(defs.map((d) => [d.key, d]))
  const seen = new Set<string>()
  const suggestions: FillSuggestion[] = []
  for (const it of items) {
    const def = byKey.get(it.key)
    if (!def || seen.has(def.key)) continue
    const value = normalize(def, it.value)
    if (value == null || value === def.current) continue
    seen.add(def.key)
    suggestions.push({ key: def.key, target: def.target, label: def.label, type: def.type, current: def.current, value, quote: String(it.quote ?? '').slice(0, 200) })
  }
  return { suggestions, deal }
}

// Записать выбранные значения. Ключи и значения проверяются заново по полям компании — из браузера может прийти что угодно.
export async function applyFill(companyId: string, dealId: string, items: { key: string; value: string }[], opts: { onlyEmpty?: boolean } = {}) {
  const { deal, defs } = await loadDeal(companyId, dealId)
  const byKey = new Map(defs.map((d) => [d.key, d]))
  const dealData: Prisma.DealUpdateInput = {}
  const contactData: Prisma.ContactUpdateInput = {}
  const dealValues: { fieldId: string; value: string }[] = []
  const contactValues: { fieldId: string; value: string }[] = []
  const applied: string[] = []

  for (const it of items) {
    const def = byKey.get(String(it?.key ?? ''))
    if (!def || (opts.onlyEmpty && def.current != null)) continue
    const value = normalize(def, String(it.value ?? ''))
    if (value == null || value === def.current) continue
    if (def.key.startsWith('df:')) dealValues.push({ fieldId: def.key.slice(3), value })
    else if (def.key.startsWith('cf:')) contactValues.push({ fieldId: def.key.slice(3), value })
    else if (def.key === 'contact.name') contactData.name = value
    else if (def.key === 'deal.budget') dealData.budget = Number(value)
    else if (def.key === 'deal.preorderAt') dealData.preorderAt = new Date(`${value}:00Z`) // как и ручной ввод: «настенное» время без пояса
    else if (def.key === 'deal.paymentMethod') dealData.paymentMethod = value as Prisma.DealUpdateInput['paymentMethod']
    else if (def.key === 'deal.deliveryMethod') dealData.deliveryMethod = value as Prisma.DealUpdateInput['deliveryMethod']
    else if (def.key === 'deal.deliveryAddress') dealData.deliveryAddress = value
    else continue
    applied.push(def.key)
  }

  if (Object.keys(dealData).length) await db.deal.update({ where: { id: deal.id }, data: dealData })
  if (Object.keys(contactData).length) await db.contact.update({ where: { id: deal.contactId }, data: contactData })
  for (const v of dealValues) {
    await db.dealCustomValue.upsert({ where: { dealId_fieldId: { dealId: deal.id, fieldId: v.fieldId } }, update: { value: v.value }, create: { dealId: deal.id, fieldId: v.fieldId, value: v.value } })
  }
  for (const v of contactValues) {
    await db.contactCustomValue.upsert({ where: { contactId_fieldId: { contactId: deal.contactId, fieldId: v.fieldId } }, update: { value: v.value }, create: { contactId: deal.contactId, fieldId: v.fieldId, value: v.value } })
  }
  return { applied }
}

// ——— Автозаполнение (крон) ———

const AUTO_BATCH = 40
const AUTO_CONCURRENCY = 4
const QUIET_MS = 3 * 60_000 // клиент затих на 3 минуты — разговор «отстоялся», можно разбирать
const MIN_GAP_MS = 20 * 60_000 // одну сделку разбираем не чаще раза в 20 минут, чтобы не тратить ключ клиента на каждое сообщение

// Сделки, где после прошлого разбора клиент что-то написал. Только последняя сделка контакта, открытая, не рабочий чат,
// переписка за последние сутки (старые чаты задним числом не разбираем) и только у компаний с включённым автозаполнением.
async function dueDeals(limit: number) {
  const platformKey = !!process.env.OPENAI_API_KEY
  return db.$queryRaw<{ id: string; companyId: string }[]>`
    SELECT d.id, d."companyId"
    FROM "Deal" d
    JOIN "Contact" c ON c.id = d."contactId"
    JOIN "AiSettings" s ON s."companyId" = d."companyId"
    JOIN "PipelineStage" ps ON ps.id = d."stageId"
    WHERE s."autoFill" AND s.enabled AND (${platformKey} OR s."apiKey" IS NOT NULL)
      AND NOT d."isWorkingChat" AND NOT ps."isWon" AND NOT ps."isLost"
      AND c."lastMessageAt" > now() - interval '24 hours'
      AND c."lastMessageAt" < ${new Date(Date.now() - QUIET_MS)}
      AND (d."aiFilledAt" IS NULL OR d."aiFilledAt" < ${new Date(Date.now() - MIN_GAP_MS)})
      AND EXISTS (
        SELECT 1 FROM "Message" m
        WHERE m."contactId" = c.id AND m.direction = 'INBOUND'
          AND m."createdAt" > COALESCE(d."aiFilledAt", 'epoch'::timestamp)
      )
      AND d."createdAt" = (SELECT max(d2."createdAt") FROM "Deal" d2 WHERE d2."contactId" = d."contactId")
    ORDER BY c."lastMessageAt" DESC
    LIMIT ${limit}`
}

export async function autoFillDeal(companyId: string, dealId: string) {
  const startedAt = new Date()
  try {
    const { suggestions } = await suggestFill(companyId, dealId, { onlyEmpty: true })
    const { applied } = suggestions.length ? await withActorName(AI_ACTOR, () => applyFill(companyId, dealId, suggestions, { onlyEmpty: true })) : { applied: [] as string[] }
    return { applied }
  } finally {
    // Отметку ставим и при ошибке: иначе сломанный ключ или битый чат разбирались бы каждые 10 минут.
    await db.deal.update({ where: { id: dealId }, data: { aiFilledAt: startedAt } }).catch(() => {})
  }
}

export async function runAutoFill({ budgetMs = 50_000 } = {}) {
  const deadline = Date.now() + budgetMs
  const deals = await dueDeals(AUTO_BATCH)
  const stoppedCompanies = new Set<string>() // ключ компании упёрся в лимит OpenAI — в этом запуске её больше не трогаем
  let done = 0
  let filled = 0
  let failed = 0
  let next = 0
  async function worker() {
    while (next < deals.length && Date.now() < deadline) {
      const d = deals[next++]
      if (stoppedCompanies.has(d.companyId)) continue
      try {
        const r = await autoFillDeal(d.companyId, d.id)
        done++
        filled += r.applied.length
      } catch (e) {
        failed++
        if (e instanceof OpenAI.APIError && (e.status === 429 || e.status === 401)) stoppedCompanies.add(d.companyId)
        else if (!(e instanceof AiError)) console.error('ai autofill failed:', d.id, e)
      }
    }
  }
  await Promise.all(Array.from({ length: AUTO_CONCURRENCY }, worker))
  return { due: deals.length, done, filled, failed }
}
