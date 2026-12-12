import crypto from 'node:crypto'
import type { MiniApp, Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { pickAssignee } from '@/lib/distribution'
import { normalizeWaId } from '@/lib/phone'
import { sendPushToUsers } from '@/lib/push'
import { firstStageFor } from '@/lib/pipelines'
import { onDealCreated } from '@/lib/deal-events'

// Приложения компании («Магазин приложений»): одна HTML-страница, собранная AI или из шаблона.
//
// Безопасность — главное здесь, потому что код пишет AI по словам пользователя:
//  • страница отдаётся с /x/<id> с заголовком CSP `sandbox` без allow-same-origin — у неё «нулевой» origin,
//    она не видит cookie и сессию Wabio, не может звать наш API и вообще ходить в сеть (connect-src 'none');
//  • данные она получает только через мост window.wabio (postMessage → родительская страница → /api/.../rpc),
//    а сервер проверяет каждый вызов: свои записи приложения, заявка в CRM — и больше ничего;
//  • на публичной странице /a/<slug> посетитель читает только поля, которые приложение явно открыло
//    (manifest.publicRead), и пишет только в разрешённые коллекции (manifest.publicWrite) — с лимитом по IP.

export const MAX_HTML = 400_000
export const MAX_APPS = 20
const MAX_RECORD_BYTES = 8_000
const MAX_RECORDS = 20_000
const NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/

export type Manifest = { publicRead: Record<string, string[]>; publicWrite: string[]; leads: boolean }
export type Mode = 'internal' | 'public'

export class RpcError extends Error {}

export function normalizeManifest(raw: unknown): Manifest {
  const m = (raw ?? {}) as { publicRead?: unknown; publicWrite?: unknown; leads?: unknown }
  const publicRead: Record<string, string[]> = {}
  // AI отдаёт publicRead массивом [{ collection, fields }], в базе храним объектом — принимаем оба вида.
  const entries: [string, unknown][] = Array.isArray(m.publicRead)
    ? (m.publicRead as { collection?: unknown; fields?: unknown }[]).map((e) => [String(e?.collection ?? ''), e?.fields])
    : Object.entries((m.publicRead ?? {}) as Record<string, unknown>)
  for (const [col, fields] of entries.slice(0, 10)) {
    if (!NAME_RE.test(col) || !Array.isArray(fields)) continue
    publicRead[col] = [...new Set(fields.map(String).filter((f) => NAME_RE.test(f)))].slice(0, 20)
  }
  const publicWrite = Array.isArray(m.publicWrite) ? [...new Set(m.publicWrite.map(String).filter((c) => NAME_RE.test(c)))].slice(0, 10) : []
  return { publicRead, publicWrite, leads: m.leads === true }
}

export function newSlug() {
  return crypto.randomBytes(8).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10).padEnd(10, '0')
}

// ── Страница в песочнице ─────────────────────────────────────────────────────────────────────────────────────

const CDN_SCRIPTS = "https://cdn.tailwindcss.com https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com"
export function frameCsp(mode: Mode) {
  // Во внутреннем режиме страница видит данные компании, поэтому у неё нет ни одного канала наружу: ни картинок
  // с чужих адресов, ни всплывающих окон. Публичной странице можно картинки и ссылки (WhatsApp, карта и т.п.).
  const sandbox = mode === 'public' ? 'sandbox allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox' : 'sandbox allow-scripts allow-forms allow-modals'
  const media = mode === 'public' ? "data: blob: https:" : 'data: blob:'
  return [
    sandbox,
    "default-src 'none'",
    `script-src 'unsafe-inline' 'unsafe-eval' ${CDN_SCRIPTS}`,
    "style-src 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
    'font-src data: https://fonts.gstatic.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com',
    `img-src ${media}`,
    `media-src ${media}`,
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'self'",
  ].join('; ')
}

// Мост: window.wabio внутри страницы. Каждый вызов — сообщение родителю, ответ приходит тоже сообщением.
function sdkScript(mode: Mode) {
  return `<script>(function(){var seq=0,pending={};
function call(method,args){return new Promise(function(resolve,reject){var id=++seq;pending[id]={resolve:resolve,reject:reject};
parent.postMessage({__wabio:1,id:id,method:method,args:args||[]},'*');
setTimeout(function(){if(pending[id]){delete pending[id];reject(new Error('Нет ответа от Wabio'))}},25000)})}
window.addEventListener('message',function(e){if(e.source!==parent)return;var d=e.data;if(!d||!d.__wabio||!pending[d.id])return;
var p=pending[d.id];delete pending[d.id];if(d.error)p.reject(new Error(d.error));else p.resolve(d.result)});
window.wabio={mode:${JSON.stringify(mode)},
context:function(){return call('context')},
db:{list:function(c,o){return call('db.list',[c,o||{}])},get:function(id){return call('db.get',[id])},add:function(c,d){return call('db.add',[c,d])},
update:function(id,d){return call('db.update',[id,d])},remove:function(id){return call('db.remove',[id])}},
crm:{lead:function(x){return call('crm.lead',[x||{}])}},
catalog:{list:function(o){return call('catalog.list',[o||{}])}},
openChat:function(id){return call('openChat',[id])}};})();</script>`
}

export function frameHtml(html: string, mode: Mode) {
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${sdkScript(mode)}`
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + head)
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${head}</head>`)
  return `<!doctype html><html><head>${head}</head><body>${html}</body></html>`
}

// ── Вызовы моста ─────────────────────────────────────────────────────────────────────────────────────────────

type Actor = { id: string; companyId: string; role: string; name: string | null; email: string }
type RecordOut = { id: string; data: Record<string, unknown>; createdAt: Date; updatedAt: Date }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

function cleanData(raw: unknown): Prisma.InputJsonObject {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new RpcError('Данные записи должны быть объектом')
  const json = JSON.stringify(raw)
  if (json.length > MAX_RECORD_BYTES) throw new RpcError('Запись слишком большая (до 8 КБ)')
  return JSON.parse(json) as Prisma.InputJsonObject
}

function collectionName(raw: unknown) {
  const c = String(raw ?? '')
  if (!NAME_RE.test(c)) throw new RpcError('Название коллекции — латиница, цифры и _, до 40 символов')
  return c
}

const pick = (data: Record<string, unknown>, fields: string[]) => Object.fromEntries(fields.filter((f) => f in data).map((f) => [f, data[f]]))

async function ownRecord(app: MiniApp, id: unknown) {
  const rec = await db.miniAppRecord.findUnique({ where: { id: String(id ?? '') } })
  if (!rec || rec.appId !== app.id) throw new RpcError('Запись не найдена')
  return rec
}

export async function runRpc(opts: {
  app: MiniApp
  mode: Mode
  actor: Actor | null // внутренний режим — сотрудник; публичный — null
  method: string
  args: unknown[]
  limit: (key: string, max: number, windowMs: number) => Promise<boolean> // лимит по IP для публичных вызовов
}): Promise<unknown> {
  const { app, mode, actor, method, args } = opts
  const manifest = normalizeManifest(app.manifest)
  const isPublic = mode === 'public'
  if (isPublic && !app.isPublic) throw new RpcError('Страница не опубликована')
  if (!isPublic && (!actor || actor.companyId !== app.companyId)) throw new RpcError('Нет доступа')

  switch (method) {
    case 'context': {
      const company = await db.company.findUnique({ where: { id: app.companyId }, select: { name: true } })
      return { mode, app: { name: app.name, isPublic: app.isPublic }, company: { name: company?.name ?? '' }, user: actor ? { name: actor.name || actor.email } : null }
    }

    case 'db.list': {
      const collection = collectionName(args[0])
      const o = (args[1] ?? {}) as { where?: Record<string, unknown>; limit?: unknown; order?: unknown }
      const allowed = isPublic ? manifest.publicRead[collection] : null
      if (isPublic && !allowed) throw new RpcError('Эта коллекция закрыта для посетителей')
      const where = Object.entries(o.where && typeof o.where === 'object' ? o.where : {}).slice(0, 5)
      for (const [f, v] of where) {
        if (!NAME_RE.test(f) || !['string', 'number', 'boolean'].includes(typeof v)) throw new RpcError('В where — только «поле: значение» (строка, число или да/нет)')
        // Фильтр по закрытому полю позволил бы угадывать скрытые данные (например, чей-то телефон).
        if (allowed && !allowed.includes(f)) throw new RpcError(`Поле ${f} закрыто для посетителей`)
      }
      const limit = Math.min(500, Math.max(1, Math.round(Number(o.limit) || 100)))
      const rows = await db.miniAppRecord.findMany({
        where: { appId: app.id, collection, AND: where.map(([f, v]) => ({ data: { path: [f], equals: v as Prisma.InputJsonValue } })) },
        orderBy: { createdAt: o.order === 'asc' ? 'asc' : 'desc' },
        take: limit,
      })
      return rows.map((r): RecordOut | { id: string; data: Record<string, unknown>; createdAt: Date } => {
        const data = (r.data ?? {}) as Record<string, unknown>
        return allowed ? { id: r.id, data: pick(data, allowed), createdAt: r.createdAt } : { id: r.id, data, createdAt: r.createdAt, updatedAt: r.updatedAt }
      })
    }

    case 'db.get': {
      if (isPublic) throw new RpcError('Недоступно посетителям')
      const r = await ownRecord(app, args[0])
      return { id: r.id, data: r.data, createdAt: r.createdAt, updatedAt: r.updatedAt }
    }

    case 'db.add': {
      const collection = collectionName(args[0])
      if (isPublic) {
        if (!manifest.publicWrite.includes(collection)) throw new RpcError('Посетители не могут сюда записывать')
        if (!(await opts.limit(`app-write:${app.id}`, 30, 3_600_000))) throw new RpcError('Слишком много отправок, попробуйте позже')
      }
      const data = cleanData(args[1])
      if ((await db.miniAppRecord.count({ where: { appId: app.id } })) >= MAX_RECORDS) throw new RpcError('В приложении слишком много записей')
      const r = await db.miniAppRecord.create({ data: { appId: app.id, companyId: app.companyId, collection, data, source: mode } })
      return { id: r.id, createdAt: r.createdAt }
    }

    case 'db.update': {
      if (isPublic) throw new RpcError('Недоступно посетителям')
      const r = await ownRecord(app, args[0])
      const data = cleanData({ ...((r.data ?? {}) as Record<string, unknown>), ...(cleanData(args[1]) as Record<string, unknown>) })
      await db.miniAppRecord.update({ where: { id: r.id }, data: { data } })
      return { id: r.id }
    }

    case 'db.remove': {
      if (isPublic) throw new RpcError('Недоступно посетителям')
      const r = await ownRecord(app, args[0])
      await db.miniAppRecord.delete({ where: { id: r.id } })
      return { ok: true }
    }

    // Каталог компании (Настройки → Каталог) — тот же, из которого берут цены сделки, счета и AI-продавец. Приложения
    // показывают товары отсюда, а не заводят свою коллекцию, чтобы владелец не вводил букеты дважды.
    case 'catalog.list': {
      const o = (args[0] ?? {}) as { category?: unknown; search?: unknown; limit?: unknown }
      const category = str(o.category, 80)
      const search = str(o.search, 80)
      const limit = Math.min(500, Math.max(1, Math.round(Number(o.limit) || 200)))
      const rows = await db.product.findMany({
        where: {
          companyId: app.companyId,
          active: true,
          ...(category ? { category } : {}),
          ...(search ? { name: { contains: search, mode: 'insensitive' as const } } : {}),
        },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
        take: limit,
        select: { id: true, name: true, description: true, price: true, unit: true, category: true, imageUrl: true },
      })
      return rows
    }

    case 'crm.lead': {
      if (isPublic) {
        if (!manifest.leads) throw new RpcError('Заявки с этой страницы выключены')
        if (!(await opts.limit(`app-lead:${app.id}`, 10, 3_600_000))) throw new RpcError('Слишком много заявок, попробуйте позже')
      }
      const lead = await createLead(app, (args[0] ?? {}) as Record<string, unknown>, actor)
      // contactId посетителю ничего не даёт (внутренние вызовы требуют входа), но позволяет связать запись с чатом.
      return isPublic ? { ok: true, contactId: lead.contactId } : { ok: true, ...lead }
    }

    default:
      throw new RpcError(`Неизвестный вызов ${method}`)
  }
}

// Заявка в CRM: контакт по телефону (как в WhatsApp), открытая сделка (или новая на первом этапе) и заметка.
// С публичной страницы — пуш владельцу и админам.
async function createLead(app: MiniApp, input: Record<string, unknown>, actor: Actor | null) {
  const waId = normalizeWaId(str(input.phone, 30))
  if (waId.length < 10 || waId.length > 15) throw new RpcError('Укажите телефон')
  const name = str(input.name, 80)
  const note = str(input.note, 2000)
  const title = str(input.title, 120) || app.name

  const contact = await db.contact.upsert({
    where: { companyId_waId: { companyId: app.companyId, waId } },
    update: {},
    create: { companyId: app.companyId, waId, name: name || null },
  })
  if (!contact.name && name) await db.contact.update({ where: { id: contact.id }, data: { name } })

  let deal = await db.deal.findFirst({
    where: { contactId: contact.id, isWorkingChat: false, pipelineStage: { isWon: false, isLost: false } },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  })
  if (!deal) {
    const stage = await firstStageFor(app.companyId)
    if (stage) {
      const assigneeId = await pickAssignee(app.companyId)
      deal = await db.deal.create({ data: { companyId: app.companyId, contactId: contact.id, title, stageId: stage.id, assigneeId, assignedAt: assigneeId ? new Date() : null }, select: { id: true } })
      onDealCreated(deal.id)
    }
  }
  // Заказ из приложения: позиции из каталога компании (цены — из каталога, не от посетителя) → позиции сделки и сумма.
  const items = await orderItems(app.companyId, input.items)
  if (deal && items.length) {
    const existing = await db.dealItem.count({ where: { dealId: deal.id } })
    await db.dealItem.createMany({ data: items.map((l, i) => ({ dealId: deal!.id, productId: l.productId, name: l.name, qty: l.qty, unit: l.unit, price: l.price, order: existing + i })) })
    const all = await db.dealItem.findMany({ where: { dealId: deal.id }, select: { qty: true, price: true } })
    await db.deal.update({ where: { id: deal.id }, data: { budget: all.reduce((s, i) => s + Math.round(i.qty * i.price), 0) } })
  }
  if (deal) {
    const lines = items.map((l) => `${l.name} × ${l.qty} — ${(l.price * l.qty).toLocaleString('ru-RU')} ₸`)
    await db.dealNote.create({ data: { dealId: deal.id, authorId: actor?.id ?? null, text: `🧩 ${app.name}${note ? `: ${note}` : ''}${lines.length ? ['', ...lines].join('\n') : ''}` } })
  }

  if (!actor) {
    const admins = await db.user.findMany({ where: { companyId: app.companyId, role: { in: ['OWNER', 'ADMIN'] } }, select: { id: true } })
    sendPushToUsers(admins.map((u) => u.id), { title: `Новая заявка · ${app.name}`, body: `${name || `+${waId}`}${note ? ` — ${note.slice(0, 100)}` : ''}`, data: { contactId: contact.id } }).catch(() => null)
  }
  return { contactId: contact.id, dealId: deal?.id ?? null }
}

async function orderItems(companyId: string, raw: unknown) {
  if (!Array.isArray(raw)) return []
  const wanted = raw.slice(0, 50).map((x) => ({ id: str((x as Record<string, unknown>)?.productId, 40), qty: Math.min(999, Math.max(0, Number((x as Record<string, unknown>)?.qty) || 1)) })).filter((x) => x.id && x.qty > 0)
  if (!wanted.length) return []
  const products = await db.product.findMany({ where: { companyId, active: true, id: { in: wanted.map((w) => w.id) } } })
  const byId = new Map(products.map((p) => [p.id, p]))
  return wanted.flatMap((w) => {
    const p = byId.get(w.id)
    return p ? [{ productId: p.id, name: p.name, qty: w.qty, unit: p.unit, price: p.price }] : []
  })
}

// ── Сохранение версий ────────────────────────────────────────────────────────────────────────────────────────

// Новая версия приложения: старая остаётся в истории (до 30 последних), откатиться можно в один клик.
export async function saveVersion(app: MiniApp, next: { html: string; manifest: Manifest; name?: string; icon?: string; description?: string }, prompt: string) {
  await db.miniAppVersion.create({ data: { appId: app.id, html: app.html, manifest: app.manifest as Prisma.InputJsonValue, prompt } })
  const old = await db.miniAppVersion.findMany({ where: { appId: app.id }, orderBy: { createdAt: 'desc' }, skip: 30, select: { id: true } })
  if (old.length) await db.miniAppVersion.deleteMany({ where: { id: { in: old.map((v) => v.id) } } })
  return db.miniApp.update({
    where: { id: app.id },
    data: {
      html: next.html,
      manifest: next.manifest as unknown as Prisma.InputJsonValue,
      ...(next.name ? { name: next.name.slice(0, 60) } : {}),
      ...(next.icon ? { icon: next.icon.slice(0, 8) } : {}),
      ...(next.description !== undefined ? { description: next.description.slice(0, 300) } : {}),
    },
  })
}

export function appSummary(a: MiniApp, recordCount?: number) {
  return {
    id: a.id,
    slug: a.slug,
    name: a.name,
    icon: a.icon,
    description: a.description,
    isPublic: a.isPublic,
    manifest: normalizeManifest(a.manifest),
    templateKey: a.templateKey,
    updatedAt: a.updatedAt,
    recordCount,
  }
}
