import type { AutomationTriggerType, Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { colorForIndex } from '@/lib/tags'
import { AiError, TEXT_MODEL, guard, record, textCost } from '@/lib/ai'
import type { BotAction } from '@/lib/bot-actions'

// «AI собирает автоматизации»: владелец пишет словами («клиент молчит сутки — напомнить», «ночью отвечать, что ответим
// утром»), AI превращает это в правила нашего движка (lib/automations-engine.ts). План сначала показывается человеку;
// названия шаблонов, тегов и сотрудников сверяются с данными компании, а то, что выполнить нельзя, отбрасывается
// с понятным предупреждением.

const TRIGGERS = ['KEYWORD', 'NEW_CONTACT', 'NO_REPLY_TIMEOUT', 'OUTSIDE_HOURS', 'CLIENT_SILENT', 'DOCUMENT_SIGNED', 'PAYMENT_RECEIVED', 'PAYMENT_FULL'] as const
const ACTIONS = ['SEND_TEXT', 'SEND_TEMPLATE', 'ADD_TAG', 'ASSIGN', 'CREATE_TASK', 'MOVE_STAGE'] as const
const DOC_TYPES = ['QUOTE', 'INVOICE', 'CONTRACT', 'ACT'] as const
const WHATSAPP_WINDOW_MIN = 24 * 60
const MAX_RULES = 8

type RawAction = { type: string; text: string | null; templateName: string | null; tagName: string | null; userEmail: string | null; title: string | null; stageName: string | null }
type RawRule = { name: string; triggerType: string; keywords: string[]; afterMinutes: number | null; startTime: string | null; endTime: string | null; days: number[]; docTypes: string[]; actions: RawAction[]; explanation: string }

// Действие плана: то, что пойдёт в движок, плюс подпись для превью. Тег может ещё не существовать — создастся при применении.
export type PlanAction =
  | { type: 'SEND_TEXT'; text: string }
  | { type: 'SEND_TEMPLATE'; templateId: string; label: string }
  | { type: 'ADD_TAG'; tagName: string }
  | { type: 'ASSIGN'; userId: string; label: string }
  | { type: 'CREATE_TASK'; title: string }
  | { type: 'MOVE_STAGE'; stageId: string; label: string }
export type PlanRule = { name: string; triggerType: AutomationTriggerType; triggerConfig: Record<string, unknown>; actions: PlanAction[]; explanation: string }
export type AutomationPlan = { rules: PlanRule[]; warnings: string[] }

const str = { type: ['string', 'null'] } as const
const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['rules'],
  properties: {
    rules: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'triggerType', 'keywords', 'afterMinutes', 'startTime', 'endTime', 'days', 'docTypes', 'actions', 'explanation'],
        properties: {
          name: { type: 'string' },
          triggerType: { type: 'string', enum: [...TRIGGERS] },
          keywords: { type: 'array', items: { type: 'string' } },
          afterMinutes: { type: ['integer', 'null'] },
          startTime: str,
          endTime: str,
          days: { type: 'array', items: { type: 'integer' } },
          docTypes: { type: 'array', items: { type: 'string', enum: [...DOC_TYPES] } },
          explanation: { type: 'string' },
          actions: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['type', 'text', 'templateName', 'tagName', 'userEmail', 'title', 'stageName'],
              properties: { type: { type: 'string', enum: [...ACTIONS] }, text: str, templateName: str, tagName: str, userEmail: str, title: str, stageName: str },
            },
          },
        },
      },
    },
  },
} as const

const hhmm = (s: string | null, fallback: number) => {
  const m = s && /^(\d{1,2}):(\d{2})$/.exec(s.trim())
  if (!m) return fallback
  const v = Number(m[1]) * 60 + Number(m[2])
  return v >= 0 && v <= 24 * 60 ? v : fallback
}

async function companyContext(companyId: string) {
  const [templates, tags, users, existing, stages] = await Promise.all([
    db.template.findMany({ where: { companyId, status: 'APPROVED' }, select: { id: true, name: true, displayName: true, language: true } }),
    db.tag.findMany({ where: { companyId }, select: { id: true, name: true } }),
    db.user.findMany({ where: { companyId }, select: { id: true, name: true, email: true, role: true } }),
    db.automation.findMany({ where: { companyId }, select: { name: true, triggerType: true } }),
    db.pipelineStage.findMany({ where: { companyId }, orderBy: { order: 'asc' }, select: { id: true, name: true } }),
  ])
  return { templates, tags, users, existing, stages }
}

// Превращает ответ AI в правила движка: сверяет названия с данными компании и отбрасывает невыполнимое.
export function resolvePlan(raw: { rules?: RawRule[] }, ctx: Awaited<ReturnType<typeof companyContext>>): AutomationPlan {
  const warnings: string[] = []
  const rules: PlanRule[] = []
  // AI может назвать шаблон техническим именем или человекочитаемым — принимаем оба.
  const byTemplate = new Map(ctx.templates.flatMap((t) => [[t.name.toLowerCase(), t], ...(t.displayName ? [[t.displayName.toLowerCase(), t]] : [])] as [string, (typeof ctx.templates)[number]][]))
  const byEmail = new Map(ctx.users.map((u) => [u.email.toLowerCase(), u]))
  const byStage = new Map(ctx.stages.map((s) => [s.name.toLowerCase(), s]))

  for (const r of (raw.rules ?? []).slice(0, MAX_RULES)) {
    if (!TRIGGERS.includes(r.triggerType as (typeof TRIGGERS)[number])) continue
    const triggerType = r.triggerType as AutomationTriggerType
    const name = String(r.name || '').trim().slice(0, 80) || 'Правило'
    let triggerConfig: Record<string, unknown> = {}
    if (triggerType === 'KEYWORD') {
      const keywords = (r.keywords ?? []).map((k) => String(k).trim()).filter(Boolean).slice(0, 20)
      if (!keywords.length) {
        warnings.push(`«${name}»: нет ключевых слов — правило пропущено`)
        continue
      }
      triggerConfig = { keywords }
    } else if (triggerType === 'NO_REPLY_TIMEOUT' || triggerType === 'CLIENT_SILENT') {
      triggerConfig = { afterMinutes: Math.min(30 * 24 * 60, Math.max(1, Math.round(Number(r.afterMinutes) || (triggerType === 'CLIENT_SILENT' ? 24 * 60 : 30)))) }
    } else if (triggerType === 'OUTSIDE_HOURS') {
      const days = [...new Set((r.days ?? []).map(Number).filter((d) => d >= 0 && d <= 6))]
      triggerConfig = { startMinute: hhmm(r.startTime, 9 * 60), endMinute: hhmm(r.endTime, 18 * 60), days: days.length ? days : [1, 2, 3, 4, 5] }
    } else if (triggerType === 'DOCUMENT_SIGNED') {
      triggerConfig = { docTypes: [...new Set((r.docTypes ?? []).filter((d) => DOC_TYPES.includes(d as (typeof DOC_TYPES)[number])))] }
    }
    const silentLong = triggerType === 'CLIENT_SILENT' && Number(triggerConfig.afterMinutes) >= WHATSAPP_WINDOW_MIN - 60

    const actions: PlanAction[] = []
    for (const a of r.actions ?? []) {
      if (a.type === 'SEND_TEXT' && a.text?.trim()) {
        if (silentLong) {
          warnings.push(`«${name}»: обычный текст через сутки молчания WhatsApp не пропустит (окно 24 ч) — сообщение заменено задачей менеджеру`)
          actions.push({ type: 'CREATE_TASK', title: `Напомнить клиенту: ${a.text.trim().slice(0, 120)}` })
        } else actions.push({ type: 'SEND_TEXT', text: a.text.trim().slice(0, 1000) })
      } else if (a.type === 'SEND_TEMPLATE' && a.templateName) {
        const t = byTemplate.get(a.templateName.trim().toLowerCase())
        if (t) actions.push({ type: 'SEND_TEMPLATE', templateId: t.id, label: t.displayName || t.name })
        else warnings.push(`«${name}»: шаблон «${a.templateName}» не найден среди одобренных — действие пропущено`)
      } else if (a.type === 'ADD_TAG' && a.tagName?.trim()) {
        actions.push({ type: 'ADD_TAG', tagName: a.tagName.trim().slice(0, 40) })
      } else if (a.type === 'ASSIGN' && a.userEmail) {
        const u = byEmail.get(a.userEmail.trim().toLowerCase())
        if (u) actions.push({ type: 'ASSIGN', userId: u.id, label: u.name || u.email })
        else warnings.push(`«${name}»: сотрудник ${a.userEmail} не найден — назначение пропущено`)
      } else if (a.type === 'CREATE_TASK' && a.title?.trim()) {
        actions.push({ type: 'CREATE_TASK', title: a.title.trim().slice(0, 200) })
      } else if (a.type === 'MOVE_STAGE' && a.stageName) {
        const st = byStage.get(a.stageName.trim().toLowerCase())
        if (st) actions.push({ type: 'MOVE_STAGE', stageId: st.id, label: st.name })
        else warnings.push(`«${name}»: этап «${a.stageName}» не найден в воронке — действие пропущено`)
      }
    }
    if (!actions.length) {
      warnings.push(`«${name}»: не осталось выполнимых действий — правило пропущено`)
      continue
    }
    rules.push({ name, triggerType, triggerConfig, actions, explanation: String(r.explanation || '').slice(0, 300) })
  }
  return { rules, warnings }
}

export async function buildAutomationPlan(companyId: string, request: string): Promise<AutomationPlan> {
  const text = request.trim()
  if (text.length < 10) throw new AiError('empty', 'Опишите, что должно происходить, хотя бы одним предложением')
  const { client } = await guard(companyId)
  const ctx = await companyContext(companyId)

  const instructions = [
    'Ты настраиваешь автоматизации в CRM для переписки с клиентами в WhatsApp. Преврати пожелания владельца в правила «когда → что сделать».',
    'Условия (triggerType):',
    '— KEYWORD: входящее сообщение содержит одно из слов keywords (короткие слова и корни, в нижнем регистре, на языках клиентов);',
    '— NEW_CONTACT: самое первое сообщение нового клиента;',
    '— NO_REPLY_TIMEOUT: клиент написал, а менеджер не ответил afterMinutes минут;',
    '— OUTSIDE_HOURS: клиент написал вне рабочего времени (startTime/endTime в формате ЧЧ:ММ, days — рабочие дни 0=вс … 6=сб);',
    '— CLIENT_SILENT: мы написали последними, а клиент молчит afterMinutes минут;',
    '— DOCUMENT_SIGNED: клиент подписал документ (docTypes: QUOTE — КП, INVOICE — счёт, CONTRACT — договор, ACT — акт; пусто — любой);',
    '— PAYMENT_RECEIVED: по сделке подтверждена любая оплата, в том числе частичная (предоплата);',
    '— PAYMENT_FULL: сделка оплачена полностью — подтверждённые оплаты покрыли сумму сделки. Для «оплачен → в работу/сборку» и «спасибо за оплату» используй ИМЕННО его.',
    'Никогда не переводи сделку на этап «оплачено» и не пиши клиенту «оплату получили» по ключевым словам («оплатил», «скинул», «перевёл»): по словам клиента оплаты ещё нет. На такие слова — только задача менеджеру проверить чек.',
    'Действия: SEND_TEXT (text) — сообщение клиенту; SEND_TEMPLATE (templateName — только из списка ниже); ADD_TAG (tagName); ASSIGN (userEmail — только из списка ниже); CREATE_TASK (title) — задача менеджеру; MOVE_STAGE (stageName — только из этапов воронки ниже) — перевести сделку на этап.',
    'Ограничение WhatsApp: обычный текст можно отправить только в течение 24 часов после последнего сообщения клиента. Для CLIENT_SILENT от суток и дольше используй SEND_TEMPLATE (если подходящий есть) или CREATE_TASK.',
    'Тексты клиенту — коротко, вежливо, как живой менеджер, на русском. Не создавай правила, которые уже есть. Не выдумывай шаблоны и сотрудников. Неиспользуемые поля заполняй null или пустым списком.',
    `Не больше ${MAX_RULES} правил. explanation — одно предложение для владельца, что делает правило.`,
    `\nОдобренные шаблоны WhatsApp: ${ctx.templates.length ? ctx.templates.map((t) => `«${t.name}»${t.displayName ? ` — ${t.displayName}` : ''} (${t.language})`).join(', ') : 'нет'}`,
    `Теги: ${ctx.tags.length ? ctx.tags.map((t) => t.name).join(', ') : 'нет (можно предложить новые)'}`,
    `Сотрудники: ${ctx.users.map((u) => `${u.name || '—'} <${u.email}> (${u.role})`).join(', ')}`,
    `Этапы воронки: ${ctx.stages.map((s) => `«${s.name}»`).join(', ')}`,
    `Уже есть правила: ${ctx.existing.length ? ctx.existing.map((a) => `«${a.name}» (${a.triggerType})`).join(', ') : 'нет'}`,
  ].join('\n')

  const res = await client.responses.create({
    model: TEXT_MODEL,
    instructions,
    input: text.slice(0, 3000),
    reasoning: { effort: 'medium' },
    max_output_tokens: 6000,
    store: false,
    text: { format: { type: 'json_schema', name: 'automation_plan', schema: PLAN_SCHEMA as unknown as Record<string, unknown>, strict: true } },
  })
  await record(companyId, textCost(TEXT_MODEL, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0))
  let raw: { rules?: RawRule[] }
  try {
    raw = JSON.parse(res.output_text)
  } catch {
    throw new AiError('failed', 'AI вернул неполный ответ, попробуйте ещё раз')
  }
  return resolvePlan(raw, ctx)
}

// Применение: правила создаются в конце списка, по умолчанию выключенными — включает человек, когда проверит тексты.
export async function applyAutomationPlan(companyId: string, plan: AutomationPlan, enable: boolean) {
  const ctx = await companyContext(companyId)
  // План пришёл из браузера — повторно проверяем, что ссылки ведут на объекты этой компании.
  const templateIds = new Set(ctx.templates.map((t) => t.id))
  const userIds = new Set(ctx.users.map((u) => u.id))
  const stageIds = new Set(ctx.stages.map((s) => s.id))
  const tagByName = new Map(ctx.tags.map((t) => [t.name.toLowerCase(), t.id]))
  let order = await db.automation.count({ where: { companyId } })
  let created = 0

  for (const rule of (plan.rules ?? []).slice(0, MAX_RULES)) {
    if (!TRIGGERS.includes(rule.triggerType as (typeof TRIGGERS)[number])) continue
    const actions: BotAction[] = []
    for (const a of rule.actions ?? []) {
      if (a.type === 'SEND_TEXT' && typeof a.text === 'string' && a.text.trim()) actions.push({ type: 'SEND_TEXT', text: a.text.trim().slice(0, 1000) })
      else if (a.type === 'SEND_TEMPLATE' && templateIds.has(a.templateId)) actions.push({ type: 'SEND_TEMPLATE', templateId: a.templateId })
      else if (a.type === 'ASSIGN' && userIds.has(a.userId)) actions.push({ type: 'ASSIGN', userId: a.userId })
      else if (a.type === 'CREATE_TASK' && typeof a.title === 'string' && a.title.trim()) actions.push({ type: 'CREATE_TASK', title: a.title.trim().slice(0, 200) })
      else if (a.type === 'MOVE_STAGE' && stageIds.has(a.stageId)) actions.push({ type: 'MOVE_STAGE', stageId: a.stageId })
      else if (a.type === 'ADD_TAG' && typeof a.tagName === 'string' && a.tagName.trim()) {
        const key = a.tagName.trim().toLowerCase()
        let tagId = tagByName.get(key)
        if (!tagId) {
          const tag = await db.tag.upsert({
            where: { companyId_name: { companyId, name: a.tagName.trim().slice(0, 40) } },
            update: {},
            create: { companyId, name: a.tagName.trim().slice(0, 40), color: colorForIndex(tagByName.size) },
          })
          tagId = tag.id
          tagByName.set(key, tagId)
        }
        actions.push({ type: 'ADD_TAG', tagId })
      }
    }
    if (!actions.length) continue
    await db.automation.create({
      data: {
        companyId,
        name: String(rule.name || 'Правило').slice(0, 80),
        enabled: enable,
        triggerType: rule.triggerType,
        triggerConfig: (rule.triggerConfig ?? {}) as Prisma.InputJsonValue,
        actions: actions as unknown as Prisma.InputJsonValue,
        order: order++,
      },
    })
    created++
  }
  return { created }
}
