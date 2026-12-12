import type { PrismaClient, Prisma } from '@prisma/client'
import { AsyncLocalStorage } from 'node:async_hooks'
import { auth } from './auth/server'

// Единый перехватчик записей — подключается один раз в lib/db.ts через
// $extends, и с этого момента ЛЮБОЕ create/update/upsert/delete по ЛЮБОЙ
// модели во всём приложении автоматически попадает в ActivityLog. Так
// гарантированно не пропускаем ни один из полусотни API-роутов — не нужно
// руками добавлять логирование в каждый по отдельности.
export const WRITE_OPERATIONS = new Set([
  'create', 'createMany', 'createManyAndReturn',
  'update', 'updateMany', 'updateManyAndReturn',
  'upsert', 'delete', 'deleteMany',
])

// Message — намеренное исключение: это сама переписка (входящие/исходящие
// WhatsApp-сообщения, летящие пачками через вебхук), а не административное
// действие. Если логировать и её, журнал утонет в шуме обычных чатов —
// а вся история сообщений и так хранится в самой таблице Message.
// ActivityLog исключаем, чтобы не логировать сам себя (бесконечная рекурсия).
// PushToken — техническая запись устройства, обновляется при каждом запуске
// приложения; это не действие пользователя, журнал она бы только засоряла.
// CapiEvent — технический журнал отправки событий в Meta (lib/capi.ts), у него есть свой интерфейс.
// WebhookEvent — сырой журнал Meta: он сам и есть журнал, а дубль его тела в ActivityLog раздул таблицу (на 23.11.2026
// это 63% записей и 131 МБ из 179 МБ базы). RateLimitHit — технические счётчики попыток входа.
// Служебные записи (расход AI, фоновые задания, срабатывания правил, синхронизация Kaspi и т.п.) — не действия людей:
// их много, и в журнале они только мешают.
const NOT_LOGGED_MODELS = new Set(['ActivityLog', 'Message', 'PushToken', 'CapiEvent', 'WebhookEvent', 'RateLimitHit', 'AiUsage', 'MiniAppJob', 'MiniAppVersion', 'AutomationRun', 'FlowRun', 'ConversationScore', 'ScoringInsight', 'KaspiShop', 'KaspiOrder', 'BroadcastRecipient'])

// Технические поля, которые двигает сама переписка: каждое входящее/исходящее сообщение обновляет lastMessageAt контакта
// и chatStatus сделки. Это не действия людей, а их запись в журнал (снимок «до», вставка строки с полными данными) на
// каждое сообщение раздувала ActivityLog и тратила процессорное время вебхуков. Правка, где меняются только эти поля,
// в журнал не пишется. Создание записи через upsert по-прежнему логируется (см. ниже).
const TECHNICAL_FIELDS = new Set(['lastMessageAt', 'chatStatus', 'slaReminderAt', 'name', 'username', 'aiFilledAt'])
const TECHNICAL_MODELS = new Set(['Contact', 'Deal'])

function onlyTechnical(model: string, operation: string, args: any): boolean {
  if (!TECHNICAL_MODELS.has(model)) return false
  const data = operation === 'upsert' ? args?.update : operation === 'update' || operation === 'updateMany' ? args?.data : null
  if (!data || typeof data !== 'object') return false
  const keys = Object.keys(data)
  if (!keys.length) return true
  // name/username сами по себе — техническое обновление только вместе с lastMessageAt (профиль из мессенджера при новом
  // сообщении); ручное переименование контакта менеджером логируется как обычно.
  if (!keys.includes('lastMessageAt') && !keys.includes('chatStatus') && !keys.includes('slaReminderAt') && !keys.includes('aiFilledAt')) return false
  return keys.every((k) => TECHNICAL_FIELDS.has(k))
}

// Поля вроде access-токенов WhatsApp или инвайт-токенов не должны осесть в
// открытом виде в журнале действий, который смогут читать админы компаний.
const SENSITIVE_KEY = /token|secret|password|pin/i

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact)
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY.test(k) && v ? '[REDACTED]' : redact(v)
    }
    return out
  }
  return value
}

// JSON.parse(JSON.stringify(...)) заодно превращает Date/Decimal в обычные
// сериализуемые значения, которые примет Json-колонка Prisma.
function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === null || value === undefined) return undefined
  return JSON.parse(JSON.stringify(redact(value)))
}

function extractCompanyId(model: string, row: any): string | null {
  if (!row) return null
  if (model === 'Company') return row.id ?? null
  return row.companyId ?? null
}

type Actor = {
  companyId: string | null
  actorUserId: string | null
  actorPlatformUserId: string | null
  actorName: string
  actorEmail: string
}

const SYSTEM_ACTOR: Actor = { companyId: null, actorUserId: null, actorPlatformUserId: null, actorName: 'Система', actorEmail: '' }

// Фоновая работа без сессии (крон), которую в журнале нужно подписать понятным именем, а не «Система»:
// withActorName('AI', () => ...) — все записи внутри подпишутся этим именем.
const namedActor = new AsyncLocalStorage<string>()
export function withActorName<T>(name: string, fn: () => Promise<T>): Promise<T> {
  return namedActor.run(name, fn)
}

// auth.getSession() читает cookies текущего запроса (Next.js request-scope
// работает и из вложенных вызовов, не только из тела роута) — поэтому не
// нужно нигде руками прокидывать "кто сейчас действует": расширение само
// узнаёт это на каждую запись.
// Кто действует — нужно только для подписи в журнале, а ищется запросом в базу на КАЖДУЮ запись (одно действие
// пользователя часто пишет 2–4 строки). Держим найденного автора минуту в памяти экземпляра функции.
const actorCache = new Map<string, { actor: Actor; at: number }>()
async function resolveActor(basePrisma: PrismaClient): Promise<Actor> {
  const named = namedActor.getStore()
  if (named) return { ...SYSTEM_ACTOR, actorName: named }
  try {
    const { data: session } = await auth.getSession()
    const email = session?.user?.email
    if (!email) return SYSTEM_ACTOR
    const hit = actorCache.get(email)
    if (hit && Date.now() - hit.at < 60_000) return hit.actor
    const actor = await findActor(basePrisma, email)
    if (actorCache.size > 1000) actorCache.clear()
    actorCache.set(email, { actor, at: Date.now() })
    return actor
  } catch {
    return SYSTEM_ACTOR
  }
}

async function findActor(basePrisma: PrismaClient, email: string): Promise<Actor> {
  const user = await basePrisma.user.findUnique({ where: { email } })
  if (user) return { companyId: user.companyId, actorUserId: user.id, actorPlatformUserId: null, actorName: user.name || user.email, actorEmail: user.email }

  const platformUser = await basePrisma.platformUser.findUnique({ where: { email } })
  if (platformUser) return { companyId: null, actorUserId: null, actorPlatformUserId: platformUser.id, actorName: platformUser.name || platformUser.email, actorEmail: platformUser.email }

  return { ...SYSTEM_ACTOR, actorName: email, actorEmail: email }
}

export async function logActivity<T>({
  basePrisma, model, operation, args, query,
}: {
  basePrisma: PrismaClient
  model: string
  operation: string
  args: any
  query: (args: any) => Promise<T>
}): Promise<T> {
  if (NOT_LOGGED_MODELS.has(model) || !WRITE_OPERATIONS.has(operation)) {
    return query(args)
  }

  if (onlyTechnical(model, operation, args)) {
    const startedAt = Date.now()
    const result = await query(args)
    // upsert, который на самом деле создал запись (новый клиент написал впервые), — это событие, его логируем.
    const createdAt = operation === 'upsert' ? (result as any)?.createdAt : null
    if (!(createdAt instanceof Date) || createdAt.getTime() < startedAt - 5_000) return result
    try {
      const actor = await resolveActor(basePrisma)
      await basePrisma.activityLog.create({
        data: {
          companyId: extractCompanyId(model, result),
          actorUserId: actor.actorUserId,
          actorPlatformUserId: actor.actorPlatformUserId,
          actorName: actor.actorName,
          actorEmail: actor.actorEmail,
          model,
          action: 'create',
          recordId: (result as any)?.id ?? null,
          after: toJson(result),
        },
      })
    } catch (e) {
      console.error('[activity-log] запись не удалась:', e)
    }
    return result
  }

  const modelKey = model.charAt(0).toLowerCase() + model.slice(1)
  const delegate = (basePrisma as any)[modelKey]

  // "До" снимаем только для одиночных операций (where — на первичный/уникальный
  // ключ). Для *Many where может матчить произвольное множество строк —
  // полный снимок был бы дорогим и раздутым, вместо этого ниже логируем сам
  // where/data и count затронутых строк.
  let before: unknown = null
  if ((operation === 'update' || operation === 'upsert' || operation === 'delete') && delegate?.findUnique) {
    try { before = await delegate.findUnique({ where: args.where }) } catch { /* нестандартный where — просто без "до" */ }
  }

  const result = await query(args)

  // Запись в журнал не должна ронять сам запрос — если это упадёт, тихо
  // логируем в консоль и отдаём результат как ни в чём не бывало.
  try {
    const actor = await resolveActor(basePrisma)
    let recordId: string | null = null
    let after: unknown = null

    if (operation === 'create' || operation === 'update' || operation === 'upsert') {
      after = result
      recordId = (result as any)?.id ?? null
    } else if (operation === 'delete') {
      recordId = (before as any)?.id ?? (result as any)?.id ?? null
    } else {
      // createMany/updateMany/deleteMany/*AndReturn — результата по каждой
      // строке нет, фиксируем хотя бы что и по какому условию изменилось.
      after = { count: (result as any)?.count, where: args.where, data: args.data }
    }

    const companyId = extractCompanyId(model, result) ?? extractCompanyId(model, before)

    await basePrisma.activityLog.create({
      data: {
        companyId,
        actorUserId: actor.actorUserId,
        actorPlatformUserId: actor.actorPlatformUserId,
        actorName: actor.actorName,
        actorEmail: actor.actorEmail,
        model,
        action: operation,
        recordId,
        before: toJson(before),
        after: toJson(after),
      },
    })
  } catch (e) {
    console.error('[activity-log] запись не удалась:', e)
  }

  return result
}
