import { db } from '@/lib/db'
import { colorForIndex } from '@/lib/tags'
import { defaultPipeline } from '@/lib/pipelines'
import { AiError, TEXT_MODEL, guard, record, textCost } from '@/lib/ai'

// «AI собирает CRM»: владелец описывает бизнес своими словами, AI предлагает воронку, поля сделки, теги и быстрые
// ответы. План сначала показывается человеку и применяется только по кнопке; существующее не удаляется, если
// в компании уже есть сделки (только добавляется недостающее).

export type SetupPlan = {
  summary: string
  stages: { name: string; kind: 'open' | 'won' | 'lost' }[]
  dealFields: { name: string; type: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT'; options: string[]; description: string }[]
  tags: { name: string }[]
  quickReplies: { title: string; body: string }[]
}

const LIMITS = { stages: 12, dealFields: 20, tags: 20, quickReplies: 15 }

// Схема ответа: строгий JSON (все поля обязательны, лишних нет), чтобы план всегда можно было разобрать.
const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'stages', 'dealFields', 'tags', 'quickReplies'],
  properties: {
    summary: { type: 'string', description: 'Одно-два предложения: как устроены продажи этого бизнеса' },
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
          type: { type: 'string', enum: ['TEXT', 'NUMBER', 'DATE', 'SELECT'] },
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

  const types = ['TEXT', 'NUMBER', 'DATE', 'SELECT'] as const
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

  return { summary: clean(r.summary, 400), stages, dealFields, tags, quickReplies }
}

export async function buildSetupPlan(companyId: string, description: string): Promise<SetupPlan> {
  const text = description.trim()
  if (text.length < 15) throw new AiError('empty', 'Опишите бизнес хотя бы в одном-двух предложениях')
  const { settings, client } = await guard(companyId)
  const company = await db.company.findUnique({ where: { id: companyId }, select: { name: true } })

  const instructions = [
    'Ты эксперт по внедрению CRM для малого бизнеса в Казахстане. Клиенты пишут в WhatsApp, Instagram и Telegram.',
    'По описанию бизнеса спроектируй CRM на русском языке:',
    `— этапы воронки продаж по порядку (4–${LIMITS.stages - 2} рабочих этапов от первой заявки до оплаты/выполнения), затем ровно один этап kind=won и один kind=lost;`,
    `— до ${LIMITS.dealFields} полей сделки, которые реально нужны менеджеру этого бизнеса (тип SELECT — только с вариантами); не добавляй имя, телефон, сумму и ответственного — они уже есть;`,
    `— до ${LIMITS.tags} коротких тегов (сегменты клиентов, источники, приоритет);`,
    `— до ${LIMITS.quickReplies} быстрых ответов клиенту в мессенджере: приветствие, уточняющие вопросы, реквизиты/оплата, доставка, напоминание. Где нужны цены, адрес или реквизиты, которых нет в описании, оставь заметную заглушку вида [цена].`,
    'Названия короткие и понятные менеджеру. Ничего не выдумывай про конкретные цены и условия.',
    settings.knowledge ? `\nЧто компания уже рассказала о себе:\n${settings.knowledge}` : '',
  ].join('\n')

  const res = await client.responses.create({
    model: TEXT_MODEL,
    instructions,
    input: `Компания: ${company?.name ?? ''}\nОписание бизнеса от владельца:\n${text.slice(0, 4000)}`,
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

export type ApplyReport = { stagesMode: 'replaced' | 'appended'; stages: number; dealFields: number; tags: number; quickReplies: number }

// Применение плана. Без сделок в компании этапы заменяются целиком; если сделки есть — только добавляются
// недостающие рабочие этапы перед финальными, чтобы не сломать существующие сделки. Поля, теги и быстрые ответы
// создаются, только если такого названия ещё нет.
export async function applySetupPlan(companyId: string, rawPlan: unknown, parts: { stages: boolean; dealFields: boolean; tags: boolean; quickReplies: boolean }): Promise<ApplyReport> {
  const plan = normalizePlan(rawPlan)
  const report: ApplyReport = { stagesMode: 'appended', stages: 0, dealFields: 0, tags: 0, quickReplies: 0 }
  const lower = (s: string) => s.toLowerCase()

  if (parts.stages) {
    // AI настраивает основную воронку; остальные воронки компании не трогаем.
    const pipeline = await defaultPipeline(companyId)
    const dealCount = await db.deal.count({ where: { companyId, pipelineStage: { pipelineId: pipeline.id } } })
    if (dealCount === 0) {
      await db.$transaction([
        db.pipelineStage.deleteMany({ where: { pipelineId: pipeline.id } }),
        db.pipelineStage.createMany({
          data: plan.stages.map((s, i) => ({ companyId, pipelineId: pipeline.id, name: s.name, order: (i + 1) * 100, isWon: s.kind === 'won', isLost: s.kind === 'lost' })),
        }),
      ])
      report.stagesMode = 'replaced'
      report.stages = plan.stages.length
    } else {
      const existing = await db.pipelineStage.findMany({ where: { pipelineId: pipeline.id }, orderBy: { order: 'asc' } })
      const names = new Set(existing.map((s) => lower(s.name)))
      const firstFinal = existing.find((s) => s.isWon || s.isLost)
      const lastOpen = [...existing].reverse().find((s) => !s.isWon && !s.isLost)
      const toAdd = plan.stages.filter((s) => s.kind === 'open' && !names.has(lower(s.name)))
      // Новые этапы встают между последним рабочим и первым финальным.
      const start = lastOpen?.order ?? 0
      const end = firstFinal?.order ?? start + (toAdd.length + 1) * 100
      const step = (end - start) / (toAdd.length + 1)
      if (toAdd.length) {
        await db.pipelineStage.createMany({ data: toAdd.map((s, i) => ({ companyId, pipelineId: pipeline.id, name: s.name, order: Math.round(start + step * (i + 1)) })) })
      }
      report.stages = toAdd.length
    }
  }

  if (parts.dealFields && plan.dealFields.length) {
    const existing = await db.dealCustomField.findMany({ where: { companyId }, select: { name: true } })
    const names = new Set(existing.map((f) => lower(f.name)))
    const toAdd = plan.dealFields.filter((f) => !names.has(lower(f.name)))
    if (toAdd.length) {
      await db.dealCustomField.createMany({
        data: toAdd.map((f, i) => ({ companyId, name: f.name, type: f.type, options: f.options, description: f.description || null, order: existing.length + i })),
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
