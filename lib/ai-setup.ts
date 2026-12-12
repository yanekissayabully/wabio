import { db } from '@/lib/db'
import { colorForIndex } from '@/lib/tags'
import { defaultPipeline } from '@/lib/pipelines'
import { AiError, TEXT_MODEL, guard, record, textCost } from '@/lib/ai'
import { defaultStageMapping, stageKey } from '@/lib/stage-mapping'

// «AI собирает CRM»: владелец описывает бизнес своими словами, AI предлагает воронку, поля сделки, теги и быстрые
// ответы. План сначала показывается человеку и применяется только по кнопке. Этапы никогда не подмешиваются к
// существующим: либо новая воронка, либо полная замена этапов в воронке без сделок (иначе повторные запуски
// накладывали этапы друг на друга).

export type SetupPlan = {
  summary: string
  pipelineName: string
  stages: { name: string; kind: 'open' | 'won' | 'lost' }[]
  dealFields: { name: string; type: PlanFieldType; options: string[]; description: string }[]
  tags: { name: string }[]
  quickReplies: { title: string; body: string }[]
}

const PLAN_FIELD_TYPES = ['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN', 'PHONE', 'TIME'] as const
type PlanFieldType = (typeof PLAN_FIELD_TYPES)[number]

// Правило про поля для промпта генератора (и созвона продаж): какие типы есть и что поле должно покрывать.
export const FIELD_RULES = [
  'Типы полей: TEXT — текст; NUMBER — число; DATE — дата; SELECT — один вариант из списка (обязательно с вариантами); BOOLEAN — да/нет; PHONE — дополнительный телефон (например, телефон получателя); TIME — время или интервал («13:00–15:00»).',
  'Обязательно заведи поле под всё, что владелец прямо перечислил как нужное (например, «нужны имя и телефон получателя» → два поля: TEXT и PHONE).',
  'Не добавляй имя и телефон самого клиента, сумму и ответственного — они в сделке уже есть.',
  'Варианты SELECT — только настоящие значения. Никаких заглушек вроде «[название филиала 1]»: если конкретных вариантов в описании нет, сделай поле TEXT.',
  'Сумма в деньгах (бюджет на букет, предоплата) — NUMBER, а не TEXT.',
].join('\n')

export const LIMITS = { stages: 12, dealFields: 20, tags: 20, quickReplies: 15 }

// Схема ответа: строгий JSON (все поля обязательны, лишних нет), чтобы план всегда можно было разобрать.
export const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'pipelineName', 'stages', 'dealFields', 'tags', 'quickReplies'],
  properties: {
    summary: { type: 'string', description: 'Одно-два предложения: как устроены продажи этого бизнеса' },
    pipelineName: { type: 'string', description: 'Короткое название воронки, 1–3 слова, например «Продажи мебели»' },
    stages: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['name', 'kind'], properties: { name: { type: 'string' }, kind: { type: 'string', enum: ['open', 'won', 'lost'] } } },
    },
    dealFields: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'type', 'options', 'description'],
        properties: {
          name: { type: 'string' },
          type: { type: 'string', enum: [...PLAN_FIELD_TYPES] },
          options: { type: 'array', items: { type: 'string' } },
          description: { type: 'string' },
        },
      },
    },
    tags: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name'], properties: { name: { type: 'string' } } } },
    quickReplies: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['title', 'body'], properties: { title: { type: 'string' }, body: { type: 'string' } } },
    },
  },
} as const

const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '')

// Приводит план (от AI или присланный обратно из браузера) к безопасному виду: длины, количества, ровно один
// «успешный» и один «проваленный» этап в конце, без дублей по названию.
export function normalizePlan(raw: unknown): SetupPlan {
  const r = (raw ?? {}) as Record<string, unknown>
  const arr = (v: unknown) => (Array.isArray(v) ? v : [])
  const uniq = <T,>(items: T[], key: (t: T) => string) => {
    const seen = new Set<string>()
    return items.filter((t) => {
      const k = key(t).toLowerCase()
      if (!k || seen.has(k)) return false
      seen.add(k)
      return true
    })
  }

  let stages = uniq(
    arr(r.stages).map((s) => {
      const o = s as Record<string, unknown>
      const kind = o.kind === 'won' || o.kind === 'lost' ? o.kind : 'open'
      return { name: clean(o.name, 60), kind } as SetupPlan['stages'][number]
    }),
    (s) => s.name,
  )
  const open = stages.filter((s) => s.kind === 'open').slice(0, LIMITS.stages - 2)
  const won = stages.find((s) => s.kind === 'won') ?? { name: 'Успешно реализовано', kind: 'won' as const }
  const lost = stages.find((s) => s.kind === 'lost') ?? { name: 'Закрыто, не реализовано', kind: 'lost' as const }
  stages = [...(open.length ? open : [{ name: 'Новая заявка', kind: 'open' as const }]), won, lost]

  const types = PLAN_FIELD_TYPES
  const dealFields = uniq(
    arr(r.dealFields).map((f) => {
      const o = f as Record<string, unknown>
      const type = types.includes(o.type as (typeof types)[number]) ? (o.type as (typeof types)[number]) : 'TEXT'
      const options = type === 'SELECT' ? uniq(arr(o.options).map((x) => clean(x, 60)), (x) => x).slice(0, 20) : []
      return { name: clean(o.name, 60), type: type === 'SELECT' && options.length === 0 ? ('TEXT' as const) : type, options, description: clean(o.description, 200) }
    }),
    (f) => f.name,
  ).slice(0, LIMITS.dealFields)

  const tags = uniq(arr(r.tags).map((t) => ({ name: clean((t as Record<string, unknown>).name, 40) })), (t) => t.name).slice(0, LIMITS.tags)
  const quickReplies = uniq(
    arr(r.quickReplies).map((q) => {
      const o = q as Record<string, unknown>
      return { title: clean(o.title, 60), body: typeof o.body === 'string' ? o.body.trim().slice(0, 1000) : '' }
    }),
    (q) => q.title,
  )
    .filter((q) => q.body)
    .slice(0, LIMITS.quickReplies)

  return { summary: clean(r.summary, 400), pipelineName: clean(r.pipelineName, 60) || 'Воронка от AI', stages, dealFields, tags, quickReplies }
}

export async function buildSetupPlan(companyId: string, description: string, brand = ''): Promise<SetupPlan> {
  const text = description.trim()
  if (text.length < 15) throw new AiError('empty', 'Опишите бизнес хотя бы в одном-двух предложениях')
  const { settings, client } = await guard(companyId)
  const company = await db.company.findUnique({ where: { id: companyId }, select: { name: true } })
  const existingFields = await db.dealCustomField.findMany({ where: { companyId }, select: { name: true, type: true }, orderBy: { order: 'asc' }, take: 60 })

  const instructions = [
    'Ты эксперт по внедрению CRM для малого бизнеса в Казахстане. Клиенты пишут в WhatsApp, Instagram и Telegram.',
    'По описанию бизнеса спроектируй CRM на русском языке:',
    `— этапы воронки продаж по порядку (4–${LIMITS.stages - 2} рабочих этапов от первой заявки до оплаты/выполнения), затем ровно один этап kind=won и один kind=lost;`,
    `— до ${LIMITS.dealFields} полей сделки, которые реально нужны менеджеру этого бизнеса;`,
    FIELD_RULES,
    existingFields.length
      ? `В CRM уже есть поля сделки: ${existingFields.map((f) => `«${f.name}» (${f.type})`).join(', ')}. Если нужное поле уже есть по смыслу (например, «Интервал доставки» и «Интервал получения»), повтори его название в точности, а не придумывай похожее: тогда обновим старое поле, а не создадим дубль.`
      : '',
    `— до ${LIMITS.tags} коротких тегов (сегменты клиентов, источники, приоритет);`,
    `— до ${LIMITS.quickReplies} быстрых ответов клиенту в мессенджере: приветствие, уточняющие вопросы, реквизиты/оплата, доставка, напоминание. Где нужны цены, адрес или реквизиты, которых нет в описании, оставь заметную заглушку вида [цена].`,
    'Названия короткие и понятные менеджеру. Ничего не выдумывай про конкретные цены и условия.',
    settings.knowledge ? `\nЧто компания уже рассказала о себе:\n${settings.knowledge}` : '',
  ].join('\n')

  const res = await client.responses.create({
    model: TEXT_MODEL,
    instructions,
    // brand — как магазин представляется клиентам; название аккаунта в Wabio часто юридическое или служебное.
    input: `${brand ? `Клиентам компания представляется как «${brand}» — в приветствии и быстрых ответах называй её только так.` : `Компания: ${company?.name ?? ''}`}\nОписание бизнеса от владельца:\n${text.slice(0, 4000)}`,
    reasoning: { effort: 'medium' },
    max_output_tokens: 8000,
    store: false,
    text: { format: { type: 'json_schema', name: 'crm_setup_plan', schema: PLAN_SCHEMA as unknown as Record<string, unknown>, strict: true } },
  })
  await record(companyId, textCost(TEXT_MODEL, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0))
  try {
    return normalizePlan(JSON.parse(res.output_text))
  } catch {
    throw new AiError('failed', 'AI вернул неполный план, попробуйте ещё раз')
  }
}

export type ApplyReport = { stagesMode: 'replaced' | 'created' | 'skipped'; pipelineId: string | null; pipelineName: string; stages: number; movedDeals: number; dealFields: number; dealFieldsUpdated: number; tags: number; quickReplies: number }
// mapping — куда перенести сделки старых этапов: { id старого этапа: номер этапа в плане }. Без mapping в воронку
// со сделками этапы не ставим (созвон продаж в таком случае создаёт новую воронку).
export type ApplyTarget = { pipelineId?: string | null; newName?: string; mapping?: Record<string, number> }

// Ставит этапы плана в существующую воронку. Старый этап, на который пришёлся этап плана, не удаляется, а
// переименовывается — у него остаются id, сделки, подсказка, обязательные поля и ссылки из автоматизаций, ботов,
// Meta-событий и Kaspi. Остальные старые этапы сливаются в выбранные: сделки переезжают, ссылки на них
// перенаправляются, сам этап удаляется. Сделки переносим напрямую, без автоматизаций и проверок этапа —
// это перестройка воронки, а не движение сделки.
async function restageInto(companyId: string, pipelineId: string, plan: SetupPlan['stages'], rawMapping: Record<string, number> | undefined) {
  const old = await db.pipelineStage.findMany({ where: { pipelineId }, orderBy: { order: 'asc' }, select: { id: true, name: true, isWon: true, isLost: true } })
  const mapping = { ...defaultStageMapping(old, plan) }
  for (const [id, idx] of Object.entries(rawMapping ?? {})) {
    if (mapping[id] !== undefined && Number.isInteger(idx) && idx >= 0 && idx < plan.length) mapping[id] = idx
  }
  // Кто «держит» этап плана: сначала старый этап с тем же названием, иначе первый по порядку.
  const keeper = new Map<number, string>()
  for (const s of old) if (stageKey(s.name) === stageKey(plan[mapping[s.id]].name) && !keeper.has(mapping[s.id])) keeper.set(mapping[s.id], s.id)
  for (const s of old) if (!keeper.has(mapping[s.id])) keeper.set(mapping[s.id], s.id)

  const ids: string[] = []
  for (const [i, st] of plan.entries()) {
    const data = { name: st.name, order: (i + 1) * 100, isWon: st.kind === 'won', isLost: st.kind === 'lost' }
    const keep = keeper.get(i)
    if (keep) {
      await db.pipelineStage.update({ where: { id: keep }, data })
      ids.push(keep)
    } else ids.push((await db.pipelineStage.create({ data: { companyId, pipelineId, ...data } })).id)
  }

  const merged = old.filter((s) => keeper.get(mapping[s.id]) !== s.id).map((s) => ({ from: s.id, to: ids[mapping[s.id]] }))
  let moved = 0
  for (const m of merged) moved += (await db.deal.updateMany({ where: { companyId, stageId: m.from }, data: { stageId: m.to } })).count
  if (merged.length) await remapStageRefs(companyId, merged)
  if (merged.length) await db.pipelineStage.deleteMany({ where: { id: { in: merged.map((m) => m.from) } } })
  // Сделки, оказавшиеся в «успешном» / «проваленном» этапе, считаем закрытыми с момента входа в этап — иначе
  // аналитика не увидит их выигранными (и не стоит ставить «сегодня», чтобы не раздуть выручку дня).
  const wonIds = ids.filter((_, i) => plan[i].kind === 'won')
  const lostIds = ids.filter((_, i) => plan[i].kind === 'lost')
  if (wonIds.length) await db.$executeRaw`UPDATE "Deal" SET "wonAt" = "stageEnteredAt" WHERE "stageId" = ANY(${wonIds}) AND "wonAt" IS NULL`
  if (lostIds.length) await db.$executeRaw`UPDATE "Deal" SET "lostAt" = "stageEnteredAt" WHERE "stageId" = ANY(${lostIds}) AND "lostAt" IS NULL`
  return moved
}

// Перенаправляет ссылки на удалённые этапы: автоматизации и боты (id этапа внутри JSON), Meta-события, Kaspi.
async function remapStageRefs(companyId: string, merged: { from: string; to: string }[]) {
  const swap = (v: unknown) => {
    let s = JSON.stringify(v ?? null)
    for (const m of merged) s = s.split(m.from).join(m.to)
    return JSON.parse(s)
  }
  const touches = (v: unknown) => merged.some((m) => JSON.stringify(v ?? null).includes(m.from))
  for (const a of await db.automation.findMany({ where: { companyId }, select: { id: true, actions: true, triggerConfig: true } })) {
    if (touches(a.actions) || touches(a.triggerConfig)) await db.automation.update({ where: { id: a.id }, data: { actions: swap(a.actions), triggerConfig: swap(a.triggerConfig) } })
  }
  for (const f of await db.flow.findMany({ where: { companyId }, select: { id: true, nodes: true, triggerConfig: true } })) {
    if (touches(f.nodes) || touches(f.triggerConfig)) await db.flow.update({ where: { id: f.id }, data: { nodes: swap(f.nodes), triggerConfig: swap(f.triggerConfig) } })
  }
  const capi = await db.capiSettings.findUnique({ where: { companyId }, select: { stageEvents: true } })
  if (capi && touches(capi.stageEvents)) {
    const events = { ...((capi.stageEvents ?? {}) as Record<string, unknown>) }
    for (const m of merged) {
      if (events[m.from] !== undefined && events[m.to] === undefined) events[m.to] = events[m.from]
      delete events[m.from]
    }
    await db.capiSettings.update({ where: { companyId }, data: { stageEvents: events as object } })
  }
  for (const m of merged) await db.kaspiShop.updateMany({ where: { companyId, stageId: m.from }, data: { stageId: m.to } })
}

// Применение плана. Этапы: target.pipelineId — поставить этапы плана в эту воронку (в воронке со сделками — только
// с картой переноса target.mapping), иначе — создать новую воронку. Поля: новое название — новое поле; то же
// название — обновляем старое поле (текст становится списком, варианты списка дополняются, поле начинает
// показываться в воронке плана). Теги и быстрые ответы создаются, только если такого названия ещё нет.
export async function applySetupPlan(companyId: string, rawPlan: unknown, parts: { stages: boolean; dealFields: boolean; tags: boolean; quickReplies: boolean }, target: ApplyTarget = {}): Promise<ApplyReport> {
  const plan = normalizePlan(rawPlan)
  const report: ApplyReport = { stagesMode: 'skipped', pipelineId: null, pipelineName: '', stages: 0, movedDeals: 0, dealFields: 0, dealFieldsUpdated: 0, tags: 0, quickReplies: 0 }
  const lower = (s: string) => s.toLowerCase()

  if (parts.stages) {
    if (target.pipelineId) {
      const pipeline = await db.pipeline.findFirst({ where: { id: target.pipelineId, companyId } })
      if (!pipeline) throw new AiError('not_found', 'Воронка не найдена')
      const dealCount = await db.deal.count({ where: { companyId, pipelineStage: { pipelineId: pipeline.id } } })
      if (dealCount > 0 && !target.mapping) throw new AiError('unsupported', `В воронке «${pipeline.name}» уже есть сделки (${dealCount}) — укажите, на какие новые этапы их перенести, или выберите «Новая воронка».`)
      report.movedDeals = await restageInto(companyId, pipeline.id, plan.stages, target.mapping)
      Object.assign(report, { stagesMode: 'replaced', pipelineId: pipeline.id, pipelineName: pipeline.name, stages: plan.stages.length })
    } else {
      await defaultPipeline(companyId) // у старых компаний без воронок сначала появится основная
      const name = (target.newName ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || plan.pipelineName
      const last = await db.pipeline.findFirst({ where: { companyId }, orderBy: { order: 'desc' } })
      const pipeline = await db.pipeline.create({ data: { companyId, name, order: (last?.order ?? 0) + 100 } })
      await db.pipelineStage.createMany({ data: plan.stages.map((s, i) => ({ companyId, pipelineId: pipeline.id, name: s.name, order: (i + 1) * 100, isWon: s.kind === 'won', isLost: s.kind === 'lost' })) })
      Object.assign(report, { stagesMode: 'created', pipelineId: pipeline.id, pipelineName: name, stages: plan.stages.length })
    }
  }

  if (parts.dealFields && plan.dealFields.length) {
    // Поля плана — для воронки плана, если воронок несколько (иначе цветочные поля полезут в сделки другой воронки).
    const scope = report.pipelineId && (await db.pipeline.count({ where: { companyId } })) > 1 ? report.pipelineId : null
    const existing = await db.dealCustomField.findMany({ where: { companyId }, select: { id: true, name: true, type: true, options: true, pipelineIds: true } })
    const byKey = new Map(existing.map((f) => [stageKey(f.name), f]))
    const toAdd: typeof plan.dealFields = []
    for (const f of plan.dealFields) {
      const old = byKey.get(stageKey(f.name))
      if (!old) { toAdd.push(f); continue }
      const data: { type?: 'SELECT'; options?: string[]; pipelineIds?: string[] } = {}
      if (f.type === 'SELECT' && (old.type === 'TEXT' || old.type === 'SELECT')) {
        const options = [...old.options, ...f.options.filter((o) => !old.options.some((x) => lower(x) === lower(o)))].slice(0, 50)
        if (old.type === 'TEXT') data.type = 'SELECT'
        if (options.length !== old.options.length) data.options = options
      }
      if (scope && old.pipelineIds.length && !old.pipelineIds.includes(scope)) data.pipelineIds = [...old.pipelineIds, scope]
      if (Object.keys(data).length) {
        await db.dealCustomField.update({ where: { id: old.id }, data })
        report.dealFieldsUpdated++
      }
    }
    if (toAdd.length) {
      await db.dealCustomField.createMany({
        data: toAdd.map((f, i) => ({ companyId, name: f.name, type: f.type, options: f.options, description: f.description || null, order: existing.length + i, pipelineIds: scope ? [scope] : [] })),
      })
    }
    report.dealFields = toAdd.length
  }

  if (parts.tags && plan.tags.length) {
    const existing = await db.tag.findMany({ where: { companyId }, select: { name: true } })
    const names = new Set(existing.map((t) => lower(t.name)))
    const toAdd = plan.tags.filter((t) => !names.has(lower(t.name)))
    if (toAdd.length) {
      await db.tag.createMany({ data: toAdd.map((t, i) => ({ companyId, name: t.name, color: colorForIndex(existing.length + i) })), skipDuplicates: true })
    }
    report.tags = toAdd.length
  }

  if (parts.quickReplies && plan.quickReplies.length) {
    const existing = await db.snippet.findMany({ where: { companyId }, select: { title: true } })
    const titles = new Set(existing.map((s) => lower(s.title)))
    const toAdd = plan.quickReplies.filter((q) => !titles.has(lower(q.title)))
    if (toAdd.length) await db.snippet.createMany({ data: toAdd.map((q) => ({ companyId, title: q.title, body: q.body })) })
    report.quickReplies = toAdd.length
  }

  return report
}
