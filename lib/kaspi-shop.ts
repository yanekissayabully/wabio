import { after } from 'next/server'
import { db } from '@/lib/db'
import { pickAssignee } from '@/lib/distribution'
import { encryptToken, decryptToken } from '@/lib/token-crypto'
import { normalizeWaId } from '@/lib/phone'
import { firstStageFor } from '@/lib/pipelines'
import { onDealCreated } from '@/lib/deal-events'
import { moveDealToStage } from '@/lib/deal-stage'
import { sendWhatsAppMessage } from '@/lib/whatsapp'
import { extractTemplateVariables, renderTemplateBody } from '@/lib/templates'
import { markWaitingClient } from '@/lib/chat-status'

// Магазин на Kaspi.kz через официальное API продавца (https://guide.kaspi.kz/partner/ru/shop/api/):
// заказы за последние 14 дней забираются периодически, новый заказ → контакт по телефону покупателя + сделка
// с позициями, смена статуса → заметка и этап (выдан — выиграна, отменён/возврат — проиграна).
// Клиенту, который не писал нам, WhatsApp разрешает только одобренный шаблон — поэтому уведомления шаблонами.

const BASE = 'https://kaspi.kz/shop/api/v2'
const STATES = ['NEW', 'SIGN_REQUIRED', 'PICKUP', 'DELIVERY', 'KASPI_DELIVERY', 'ARCHIVE'] as const
const WINDOW_MS = 14 * 86_400_000
const MIN_SYNC_GAP_MS = 3 * 60_000

export const STATUS_LABELS: Record<string, string> = {
  APPROVED_BY_BANK: 'Ждёт принятия',
  ACCEPTED_BY_MERCHANT: 'Принят',
  COMPLETED: 'Выдан',
  CANCELLED: 'Отменён',
  CANCELLING: 'Отменяется',
  KASPI_DELIVERY_RETURN_REQUESTED: 'Ожидает возврата',
  RETURNED: 'Возвращён',
}
const DELIVERY_LABELS: Record<string, string> = {
  DELIVERY_LOCAL: 'доставка по городу',
  DELIVERY_PICKUP: 'самовывоз',
  DELIVERY_REGIONAL_TODOOR: 'доставка по Казахстану до двери',
  DELIVERY_REGIONAL_PICKUP: 'доставка по Казахстану до пункта выдачи',
}

export class KaspiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

type JsonApi = { data?: unknown; included?: unknown[]; meta?: { pageCount?: number; totalCount?: number } }
type KOrder = { id: string; attributes: Record<string, unknown>; relationships?: Record<string, { data?: { id?: string; type?: string } }> }

async function call(token: string, method: 'GET' | 'POST', path: string, body?: unknown): Promise<JsonApi> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/vnd.api+json', Accept: 'application/vnd.api+json', 'X-Auth-Token': token },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    throw new KaspiError(0, 'Kaspi не отвечает — попробуйте позже')
  }
  if (res.status === 401 || res.status === 403) throw new KaspiError(res.status, 'Kaspi не принял токен — проверьте его в кабинете продавца')
  if (!res.ok) throw new KaspiError(res.status, `Kaspi ответил ошибкой ${res.status}`)
  return (await res.json().catch(() => ({}))) as JsonApi
}

const qs = (p: Record<string, string | number>) => Object.entries(p).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&')

function ordersQuery(state: string, from: number, to: number, page: number) {
  return `/orders?${qs({
    'page[number]': page,
    'page[size]': 100,
    'filter[orders][state]': state,
    'filter[orders][creationDate][$ge]': from,
    'filter[orders][creationDate][$le]': to,
    'include[orders]': 'user',
  })}`
}

// Проверка токена: короткий запрос новых заказов за сутки.
export async function checkKaspiToken(token: string) {
  const now = Date.now()
  await call(token, 'GET', ordersQuery('NEW', now - 86_400_000, now, 0).replace('page%5Bsize%5D=100', 'page%5Bsize%5D=1'))
}

export async function saveKaspiToken(companyId: string, token: string) {
  const data = { token: encryptToken(token), tokenLast4: token.slice(-4), lastError: '' }
  await db.kaspiShop.upsert({ where: { companyId }, update: data, create: { companyId, ...data } })
}

const s = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v))

function customerOf(order: KOrder, included: unknown[]) {
  const a = order.attributes
  const c = (a.customer ?? {}) as Record<string, unknown>
  const userId = order.relationships?.user?.data?.id
  const user = (included as { id?: string; type?: string; attributes?: Record<string, unknown> }[]).find((i) => i.id === userId)?.attributes ?? {}
  const name = [s(c.firstName || user.firstName), s(c.lastName || user.lastName)].filter(Boolean).join(' ').trim() || s(c.name)
  const phoneRaw = s(c.cellPhone || user.cellPhone || a.phoneAlias || (a.recipient as Record<string, unknown> | undefined)?.cellPhone)
  const phone = phoneRaw ? normalizeWaId(phoneRaw) : ''
  return { name, phone: phone.length >= 10 ? phone : '' }
}

type Entry = { name: string; qty: number; price: number; code: string }

// Позиции заказа: /orders/{id}/entries; название — из offer или отдельным запросом карточки товара.
async function entriesOf(token: string, orderId: string): Promise<Entry[]> {
  const res = await call(token, 'GET', `/orders/${orderId}/entries`).catch(() => null)
  const rows = Array.isArray(res?.data) ? (res!.data as { id: string; attributes: Record<string, unknown> }[]) : []
  const out: Entry[] = []
  for (const r of rows.slice(0, 30)) {
    const a = r.attributes ?? {}
    const offer = (a.offer ?? {}) as Record<string, unknown>
    let name = s(offer.name || a.name)
    let code = s(offer.code || a.code)
    if (!name) {
      const p = await call(token, 'GET', `/orderentries/${r.id}/product`).catch(() => null)
      const pa = ((p?.data ?? {}) as { attributes?: Record<string, unknown> }).attributes ?? {}
      name = s(pa.name) || 'Товар Kaspi'
      code = code || s(pa.code)
    }
    const qty = Number(a.quantity) || 1
    const price = Math.round(Number(a.basePrice) || (Number(a.totalPrice) || 0) / qty)
    out.push({ name, qty, price, code })
  }
  return out
}

async function stageIn(dealId: string, kind: 'isWon' | 'isLost') {
  const deal = await db.deal.findUnique({ where: { id: dealId }, select: { pipelineStage: { select: { pipelineId: true } } } })
  if (!deal) return null
  return db.pipelineStage.findFirst({ where: { pipelineId: deal.pipelineStage.pipelineId, [kind]: true }, orderBy: { order: 'asc' } })
}

// Шаблон WhatsApp клиенту: переменные по порядку — имя, номер заказа, сумма.
async function notifyByTemplate(companyId: string, templateId: string | null, contactId: string, phone: string, vars: string[]) {
  if (!templateId || !phone) return false
  const tpl = await db.template.findUnique({ where: { id: templateId } })
  if (!tpl || tpl.companyId !== companyId || tpl.status !== 'APPROVED') return false
  const account = await db.whatsAppAccount.findUnique({ where: { id: tpl.whatsappAccountId } })
  if (!account || account.status !== 'ACTIVE') return false
  const n = extractTemplateVariables(tpl.body).length
  const variables = vars.slice(0, n)
  const sent = await sendWhatsAppMessage(account, phone, { type: 'template', name: tpl.name, language: tpl.language, variables })
  if (!sent.ok) return false
  await db.message.create({ data: { companyId, whatsappAccountId: account.id, contactId, direction: 'OUTBOUND', waMessageId: sent.waMessageId, type: 'template', body: renderTemplateBody(tpl.body, variables), status: 'sent', automated: true } })
  await db.contact.update({ where: { id: contactId }, data: { lastMessageAt: new Date() } })
  await markWaitingClient(contactId)
  return true
}

export async function acceptKaspiOrder(companyId: string, kaspiOrderId: string) {
  const shop = await db.kaspiShop.findUnique({ where: { companyId } })
  const order = await db.kaspiOrder.findUnique({ where: { id: kaspiOrderId } })
  if (!shop || !order || order.companyId !== companyId) throw new KaspiError(404, 'Заказ не найден')
  await call(decryptToken(shop.token), 'POST', '/orders', { data: { type: 'orders', id: order.kaspiId, attributes: { code: order.code, status: 'ACCEPTED_BY_MERCHANT' } } })
  await db.kaspiOrder.update({ where: { id: order.id }, data: { status: 'ACCEPTED_BY_MERCHANT' } })
  if (order.dealId) await db.dealNote.create({ data: { dealId: order.dealId, text: `🛍 Заказ Kaspi №${order.code} принят в Kaspi` } })
}

export async function syncKaspiShop(companyId: string, now = new Date()) {
  const shop = await db.kaspiShop.findUnique({ where: { companyId } })
  if (!shop || !shop.enabled) return { created: 0, updated: 0 }
  const token = decryptToken(shop.token)
  const to = now.getTime()
  const from = to - WINDOW_MS
  let created = 0
  let updated = 0
  try {
    for (const state of STATES) {
      for (let page = 0; page < 20; page++) {
        const res = await call(token, 'GET', ordersQuery(state, from, to, page))
        const orders = (Array.isArray(res.data) ? res.data : []) as KOrder[]
        for (const o of orders) {
          const r = await upsertOrder(companyId, shop, token, o, res.included ?? [])
          if (r === 'created') created++
          else if (r === 'updated') updated++
        }
        if (orders.length < 100 || page + 1 >= (res.meta?.pageCount ?? 1)) break
      }
    }
    await db.kaspiShop.update({ where: { companyId }, data: { lastSyncAt: now, lastError: '' } })
  } catch (e) {
    await db.kaspiShop.update({ where: { companyId }, data: { lastSyncAt: now, lastError: e instanceof Error ? e.message : String(e) } })
    throw e
  }
  return { created, updated }
}

async function upsertOrder(companyId: string, shop: NonNullable<Awaited<ReturnType<typeof db.kaspiShop.findUnique>>>, token: string, o: KOrder, included: unknown[]): Promise<'created' | 'updated' | 'same'> {
  const a = o.attributes ?? {}
  const code = s(a.code)
  const status = s(a.status)
  const state = s(a.state)
  const total = Math.round(Number(a.totalPrice) || 0)
  const orderedAt = new Date(Number(a.creationDate) || Date.now())
  const existing = await db.kaspiOrder.findUnique({ where: { companyId_kaspiId: { companyId, kaspiId: o.id } } })

  if (existing) {
    if (existing.status === status && existing.state === state) return 'same'
    await db.kaspiOrder.update({ where: { id: existing.id }, data: { status, state } })
    if (existing.dealId && existing.status !== status) {
      await db.dealNote.create({ data: { dealId: existing.dealId, text: `🛍 Заказ Kaspi №${code}: ${STATUS_LABELS[status] ?? status}` } })
      const kind = status === 'COMPLETED' ? 'isWon' : status === 'CANCELLED' || status === 'RETURNED' ? 'isLost' : null
      if (kind) {
        const stage = await stageIn(existing.dealId, kind)
        if (stage) await moveDealToStage(existing.dealId, stage.id).catch(() => null)
      }
      if (status === 'COMPLETED' && existing.contactId && !existing.notified.includes('done')) {
        const ok = await notifyByTemplate(companyId, shop.doneTemplateId, existing.contactId, existing.phone, [existing.customerName || 'клиент', code, `${total.toLocaleString('ru-RU')} ₸`]).catch(() => false)
        if (ok) await db.kaspiOrder.update({ where: { id: existing.id }, data: { notified: [...existing.notified, 'done'] } })
      }
    }
    return 'updated'
  }

  const { name, phone } = customerOf(o, included)
  const entries = await entriesOf(token, o.id)
  let contactId: string | null = null
  let dealId: string | null = null
  if (phone) {
    const contact = await db.contact.upsert({
      where: { companyId_waId: { companyId, waId: phone } },
      update: {},
      create: { companyId, waId: phone, name: name || null },
    })
    if (!contact.name && name) await db.contact.update({ where: { id: contact.id }, data: { name } })
    contactId = contact.id
    const chosen = shop.stageId ? await db.pipelineStage.findFirst({ where: { id: shop.stageId, companyId } }) : null
    const stage = chosen ?? (await firstStageFor(companyId))
    if (stage) {
      const assigneeId = await pickAssignee(companyId)
      const deal = await db.deal.create({ data: { companyId, contactId, title: `Kaspi №${code}`, stageId: stage.id, budget: total || null, source: 'Kaspi Магазин', channel: 'Kaspi', assigneeId, assignedAt: assigneeId ? new Date() : null } })
      dealId = deal.id
      const codes = entries.map((e) => e.code).filter(Boolean)
      const products = codes.length ? await db.product.findMany({ where: { companyId, sku: { in: codes } }, select: { id: true, sku: true } }) : []
      if (entries.length) {
        await db.dealItem.createMany({ data: entries.map((e, i) => ({ dealId: deal.id, productId: products.find((p) => p.sku === e.code)?.id ?? null, name: e.name, qty: e.qty, unit: 'шт', price: e.price, order: i })) })
      }
      const delivery = DELIVERY_LABELS[s(a.deliveryMode)] ?? s(a.deliveryMode)
      const address = s((a.deliveryAddress as Record<string, unknown> | undefined)?.formattedAddress)
      const lines = [
        `🛍 Заказ Kaspi №${code} на ${total.toLocaleString('ru-RU')} ₸ — ${STATUS_LABELS[status] ?? status}`,
        ...entries.map((e) => `• ${e.name} × ${e.qty} — ${(e.price * e.qty).toLocaleString('ru-RU')} ₸`),
        delivery ? `Получение: ${delivery}${address ? `, ${address}` : ''}` : '',
        a.paymentMode === 'PAY_WITH_CREDIT' ? 'Оплата: кредит/рассрочка Kaspi' : '',
      ].filter(Boolean)
      await db.dealNote.create({ data: { dealId: deal.id, text: lines.join('\n') } })
      onDealCreated(deal.id)
    }
  }
  const row = await db.kaspiOrder.create({ data: { companyId, kaspiId: o.id, code, status, state, total, customerName: name, phone, dealId, contactId, orderedAt } })

  if (shop.autoAccept && status === 'APPROVED_BY_BANK') {
    await acceptKaspiOrder(companyId, row.id).catch((e) => console.error('kaspi accept failed:', e))
  }
  if (contactId && orderedAt.getTime() > Date.now() - 2 * 86_400_000) {
    // Уведомляем только о свежих заказах: при первом подключении старые за 14 дней не трогаем.
    const ok = await notifyByTemplate(companyId, shop.newOrderTemplateId, contactId, phone, [name || 'клиент', code, `${total.toLocaleString('ru-RU')} ₸`]).catch(() => false)
    if (ok) await db.kaspiOrder.update({ where: { id: row.id }, data: { notified: ['new'] } })
  }
  return 'created'
}

// Из опроса инбокса: не чаще раза в 3 минуты на компанию, после ответа (after), ошибки не мешают инбоксу.
export function maybeSyncKaspi(companyId: string) {
  const run = async () => {
    const shop = await db.kaspiShop.findUnique({ where: { companyId }, select: { enabled: true, lastSyncAt: true } })
    if (!shop?.enabled || (shop.lastSyncAt && Date.now() - shop.lastSyncAt.getTime() < MIN_SYNC_GAP_MS)) return
    // Сразу отмечаем время: параллельные опросы других вкладок не запустят вторую синхронизацию.
    const claimed = await db.kaspiShop.updateMany({ where: { companyId, OR: [{ lastSyncAt: null }, { lastSyncAt: shop.lastSyncAt }] }, data: { lastSyncAt: new Date() } })
    if (claimed.count === 0) return
    await syncKaspiShop(companyId).catch((e) => console.error('kaspi sync failed:', e))
  }
  try {
    after(run)
  } catch {
    void run()
  }
}

export async function syncAllKaspiShops() {
  const shops = await db.kaspiShop.findMany({ where: { enabled: true }, select: { companyId: true } })
  let total = 0
  for (const { companyId } of shops) {
    const r = await syncKaspiShop(companyId).catch(() => ({ created: 0 }))
    total += r.created
  }
  return total
}
