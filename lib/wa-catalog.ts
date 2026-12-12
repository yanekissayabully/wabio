import type { Product, WhatsAppAccount } from '@prisma/client'
import { db } from '@/lib/db'
import { pickAssignee } from '@/lib/distribution'
import { markWaitingClient } from '@/lib/chat-status'
import { onDealCreated } from '@/lib/deal-events'
import { firstStageFor } from '@/lib/pipelines'

// Каталог в профиле WhatsApp (Meta Commerce): наш каталог товаров выгружается в каталог Meta, привязанный к номеру.
// Клиент видит «Каталог» в профиле компании, менеджер шлёт карточки товаров в чат, а корзина клиента приходит
// заказом (webhook type=order) и становится позициями сделки.
// Создание каталога и правка товаров через API требуют у приложения разрешения catalog_management — если его нет,
// каталог создают в Commerce Manager и привязывают в WhatsApp Manager, а мы только выгружаем товары и включаем показ.

const GRAPH = `https://graph.facebook.com/${process.env.META_COMMERCE_GRAPH_VERSION || 'v21.0'}`
const SITE = () => process.env.SITE_URL || 'https://wabio.kz'

export class CatalogError extends Error {
  constructor(public code: 'permission' | 'not_found' | 'meta' | 'no_account', message: string) {
    super(message)
  }
}

type Account = Pick<WhatsAppAccount, 'id' | 'wabaId' | 'phoneNumberId' | 'accessToken' | 'catalogId'>

async function graph(account: Account, method: 'GET' | 'POST', path: string, params: Record<string, unknown> = {}) {
  const url = new URL(`${GRAPH}/${path}`)
  const init: RequestInit = { method, headers: { Authorization: `Bearer ${account.accessToken}` }, signal: AbortSignal.timeout(20_000) }
  if (method === 'GET') for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
  else {
    init.headers = { ...init.headers, 'Content-Type': 'application/json' }
    init.body = JSON.stringify(params)
  }
  const res = await fetch(url, init)
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_subcode?: number; error_user_msg?: string }; [k: string]: unknown }
  if (!res.ok || json.error) {
    const raw = json.error ?? {}
    // У Meta понятное человеку объяснение лежит в error_user_msg, а message бывает «An unknown error occurred».
    const e = { ...raw, message: raw.error_user_msg || raw.message }
    const step = `${method} ${path.replace(/^\d+/, '{id}').replace(/\/\d+/g, '/{id}')}`
    console.error('wa catalog: Meta error', step, JSON.stringify(e))
    // 10 / 200 / 3 — нет разрешения у приложения или токена. Показываем ответ Meta и права токена —
    // по ним сразу видно, чего не хватает (сам токен не раскрывается).
    if (e.code === 10 || e.code === 200 || e.code === 3 || /permission/i.test(e.message ?? '')) {
      const scopes = await tokenScopes(account.accessToken ?? '')
      throw new CatalogError('permission', `Meta не дала доступ (шаг ${step}): ${e.message ?? 'нет разрешения'}. Права токена номера: ${scopes ?? 'не удалось узнать'}`)
    }
    throw new CatalogError('meta', `${e.message || `Meta ответила ошибкой ${res.status}`} (шаг ${step})`)
  }
  return json
}

// Какие права есть у токена номера (debug_token с ключом приложения) — только названия прав.
async function tokenScopes(token: string) {
  const appId = process.env.META_APP_ID
  const appSecret = process.env.META_APP_SECRET
  if (!token || !appId || !appSecret) return null
  try {
    const r = await fetch(`${GRAPH}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${appId}|${appSecret}`, { signal: AbortSignal.timeout(10_000) })
    const j = (await r.json()) as { data?: { scopes?: string[] } }
    return j.data?.scopes?.join(', ') ?? null
  } catch {
    return null
  }
}

export async function primaryAccount(companyId: string) {
  const account = await db.whatsAppAccount.findFirst({ where: { companyId, status: 'ACTIVE' }, orderBy: { createdAt: 'asc' } })
  if (!account) throw new CatalogError('no_account', 'Сначала подключите номер WhatsApp')
  return account
}

// Состояние: какой каталог привязан к WABA и виден ли он в профиле номера.
export async function catalogStatus(companyId: string) {
  const account = await primaryAccount(companyId)
  let connected: string | null = account.catalogId
  let visible: boolean | null = null
  let cart: boolean | null = null
  let error = ''
  try {
    const cats = (await graph(account, 'GET', `${account.wabaId}/product_catalogs`)) as { data?: { id: string }[] }
    // Meta показывает привязанный каталог только если у ключа Wabio есть к нему доступ. Пустой ответ при сохранённом
    // вручную ID — не повод его стирать: карточкам и заказам нужен только ID и привязка в WhatsApp Manager.
    const fromMeta = cats.data?.[0]?.id ?? null
    connected = fromMeta ?? account.catalogId
    if (fromMeta && fromMeta !== account.catalogId) await db.whatsAppAccount.update({ where: { id: account.id }, data: { catalogId: fromMeta } })
    const settings = (await graph(account, 'GET', `${account.phoneNumberId}/whatsapp_commerce_settings`)) as { data?: { is_catalog_visible?: boolean; is_cart_enabled?: boolean }[] }
    visible = settings.data?.[0]?.is_catalog_visible ?? null
    cart = settings.data?.[0]?.is_cart_enabled ?? null
  } catch (e) {
    error = e instanceof Error ? e.message : String(e)
  }
  const numbers = await db.whatsAppAccount.findMany({ where: { companyId, status: 'ACTIVE' }, select: { displayPhoneNumber: true, catalogId: true } })
  return { accountId: account.id, catalogId: connected, visible, cart, syncedAt: account.catalogSyncedAt, error, numbers: numbers.map((n) => ({ phone: n.displayPhoneNumber, hasCatalog: !!n.catalogId })) }
}

// Создать каталог и привязать к номеру (нужен catalog_management). Если каталог уже создан в Commerce Manager —
// можно передать его id: тогда только привязываем.
export async function connectCatalog(companyId: string, existingCatalogId?: string): Promise<{ catalogId: string; warning: string }> {
  let warning = ''
  const account = await primaryAccount(companyId)
  let catalogId = existingCatalogId?.trim()
  if (catalogId && !/^\d{5,25}$/.test(catalogId)) throw new CatalogError('meta', 'ID каталога — это число из Commerce Manager')
  // Каталог уже привязан к номеру в WhatsApp Manager — просто берём его (доступ к самому каталогу для этого не нужен).
  if (!catalogId) {
    const linked = (await graph(account, 'GET', `${account.wabaId}/product_catalogs`).catch(() => ({}))) as { data?: { id: string }[] }
    if (linked.data?.[0]?.id) catalogId = linked.data[0].id
  }
  if (!catalogId) {
    const waba = (await graph(account, 'GET', account.wabaId, { fields: 'owner_business_info' })) as { owner_business_info?: { id?: string } }
    const businessId = waba.owner_business_info?.id
    if (!businessId) throw new CatalogError('meta', 'Не удалось узнать бизнес-аккаунт Meta этого номера')
    const company = await db.company.findUnique({ where: { id: companyId }, select: { name: true } })
    const created = (await graph(account, 'POST', `${businessId}/owned_product_catalogs`, { name: `${company?.name ?? 'Каталог'} — WhatsApp` }).catch((e) => {
      // Ключ подключения номера — не администратор бизнеса, создать каталог через API Meta не даёт.
      if (e instanceof CatalogError && e.code === 'permission') throw new CatalogError('permission', `Meta не разрешает Wabio создать каталог сама. Создайте каталог в Commerce Manager, привяжите его к номеру в WhatsApp Manager («Инструменты аккаунта» → «Каталог») и нажмите «Подключить» здесь с пустым полем — Wabio найдёт его сам.`)
      throw e
    })) as { id?: string }
    catalogId = created.id
    if (!catalogId) throw new CatalogError('meta', 'Meta не вернула id каталога')
  }
  // Каталог могли уже привязать в WhatsApp Manager — тогда повторная привязка через API не нужна (и может быть запрещена).
  try {
    await graph(account, 'POST', `${account.wabaId}/product_catalogs`, { catalog_id: catalogId })
  } catch (e) {
    const linked = (await graph(account, 'GET', `${account.wabaId}/product_catalogs`).catch(() => ({}))) as { data?: { id: string; name?: string }[] }
    if (!linked.data?.some((c) => c.id === catalogId)) {
      // Диагностика: видит ли ключ Wabio этот каталог и что уже привязано к номеру — по этому сразу понятно, что чинить.
      const visible = await graph(account, 'GET', catalogId, { fields: 'id,name' }).then((c) => `да («${(c as { name?: string }).name ?? ''}»)`).catch((err) => `нет — ${err instanceof Error ? err.message : err}`)
      const linkedList = linked.data?.length ? linked.data.map((c) => `${c.id}${c.name ? ` «${c.name}»` : ''}`).join(', ') : 'ничего'
      const base = e instanceof Error ? e.message : String(e)
      // ID ввели руками: каталог мог быть привязан в WhatsApp Manager, просто ключ Wabio его не видит. Сохраняем —
      // для карточек в чате и заказов из корзины этого достаточно; выгрузка товаров тогда будет недоступна.
      if (!existingCatalogId) throw new CatalogError(e instanceof CatalogError ? e.code : 'meta', `${base}. Проверка: Wabio видит каталог ${catalogId}: ${visible}. К номеру сейчас привязано: ${linkedList}.`)
      warning = `Сохранил ID ${catalogId}, но Meta не показывает этот каталог ключу Wabio. Если каталог привязан к номеру в WhatsApp Manager — карточки товаров в чате и заказы работают. Товары тогда заводите в Commerce Manager вручную: «ID контента» = артикул из Wabio.`
    }
  }
  await graph(account, 'POST', `${account.phoneNumberId}/whatsapp_commerce_settings`, { is_catalog_visible: true, is_cart_enabled: true }).catch((e) => {
    if (!warning) throw e
  })
  // ID ввели руками (Meta не показывает каталог ключу) — у компании может быть несколько номеров, а каталог привязан
  // к нужному в WhatsApp Manager: сохраняем ID на все активные номера и включаем показ каталога на каждом.
  if (warning) {
    const others = await db.whatsAppAccount.findMany({ where: { companyId, status: 'ACTIVE', id: { not: account.id } } })
    for (const o of others) await graph(o, 'POST', `${o.phoneNumberId}/whatsapp_commerce_settings`, { is_catalog_visible: true, is_cart_enabled: true }).catch(() => null)
    await db.whatsAppAccount.updateMany({ where: { companyId, status: 'ACTIVE' }, data: { catalogId } })
  } else {
    await db.whatsAppAccount.updateMany({ where: { companyId, wabaId: account.wabaId }, data: { catalogId } })
  }
  return { catalogId, warning }
}

export async function setCatalogVisibility(companyId: string, visible: boolean, cart: boolean) {
  const account = await primaryAccount(companyId)
  await graph(account, 'POST', `${account.phoneNumberId}/whatsapp_commerce_settings`, { is_catalog_visible: visible, is_cart_enabled: cart })
}

export const retailerId = (p: Pick<Product, 'id' | 'sku'>) => p.sku || p.id

// Выгрузка: активные товары с фото — создать или обновить, скрытые и удалённые — убрать из каталога Meta.
export async function syncCatalog(companyId: string) {
  const account = await primaryAccount(companyId)
  if (!account.catalogId) throw new CatalogError('not_found', 'Сначала подключите каталог')
  const company = await db.company.findUnique({ where: { id: companyId }, select: { name: true } })
  const products = await db.product.findMany({ where: { companyId } })
  const requests: { method: 'UPDATE' | 'DELETE'; data: Record<string, unknown> }[] = []
  const skipped: string[] = []
  for (const p of products) {
    if (!p.active) {
      if (p.waStatus) requests.push({ method: 'DELETE', data: { id: retailerId(p) } })
      continue
    }
    if (!p.imageUrl) {
      skipped.push(p.id)
      continue
    }
    requests.push({
      method: 'UPDATE',
      data: {
        id: retailerId(p),
        title: p.name.slice(0, 200),
        description: (p.description || p.name).slice(0, 5000),
        availability: 'in stock',
        condition: 'new',
        price: `${p.price} KZT`,
        link: `${SITE()}/p/${p.id}`,
        image_link: p.imageUrl,
        brand: (company?.name ?? 'Wabio').slice(0, 100),
      },
    })
  }
  for (let i = 0; i < requests.length; i += 1000) {
    await graph(account, 'POST', `${account.catalogId}/items_batch`, { item_type: 'PRODUCT_ITEM', allow_upsert: true, requests: requests.slice(i, i + 1000) }).catch((e) => {
      // Каталог создан вручную, и у ключа Wabio нет доступа на запись — товары тогда заводят в Commerce Manager руками.
      throw new CatalogError(e instanceof CatalogError ? e.code : 'meta', `Wabio не может сама загрузить товары в этот каталог (${e instanceof Error ? e.message : e}). Добавьте товары в Commerce Manager вручную и в поле «ID контента» укажите артикул из Wabio — карточки из чата и заказы будут работать.`)
    })
  }
  const now = new Date()
  await db.$transaction([
    db.product.updateMany({ where: { companyId, active: true, imageUrl: { not: null } }, data: { waStatus: 'synced', waError: '' } }),
    db.product.updateMany({ where: { companyId, id: { in: skipped } }, data: { waStatus: 'error', waError: 'нужно фото' } }),
    db.product.updateMany({ where: { companyId, active: false }, data: { waStatus: '', waError: '' } }),
    db.whatsAppAccount.updateMany({ where: { companyId, wabaId: account.wabaId }, data: { catalogSyncedAt: now } }),
  ])
  return { sent: requests.filter((r) => r.method === 'UPDATE').length, removed: requests.filter((r) => r.method === 'DELETE').length, skipped: skipped.length }
}

// Карточки товаров в чат (только внутри 24-часового окна): один товар — single product, несколько — список до 30.
export async function sendProducts(companyId: string, contactId: string, productIds: string[], text: string, senderId: string) {
  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== companyId || contact.channel !== 'WHATSAPP') throw new CatalogError('meta', 'Карточки товаров можно отправить только в WhatsApp')
  const last = await db.message.findFirst({ where: { contactId, direction: 'INBOUND', whatsappAccountId: { not: null } }, orderBy: { createdAt: 'desc' } })
  if (!last || Date.now() - last.createdAt.getTime() > 24 * 3_600_000) throw new CatalogError('meta', 'Клиент писал больше суток назад — карточки можно отправить только в открытом окне 24 часа')
  const account = await db.whatsAppAccount.findUnique({ where: { id: last.whatsappAccountId! } })
  if (!account?.catalogId) throw new CatalogError('not_found', `Клиент пишет на номер ${account?.displayPhoneNumber ?? ''}, а к нему в Wabio не подключён каталог (Настройки → Каталог → «Подключить» с ID каталога)`)
  // Выгруженные Wabio или заведённые в Commerce Manager вручную с артикулом как ID контента (Meta сама отбросит те, которых нет).
  const products = (await db.product.findMany({ where: { companyId, id: { in: productIds }, active: true, OR: [{ waStatus: 'synced' }, { sku: { not: '' } }] } })).slice(0, 30)
  if (!products.length) throw new CatalogError('meta', 'Выберите товары из каталога WhatsApp (выгруженные Wabio или с артикулом)')
  const body = text.trim().slice(0, 1000) || (products.length === 1 ? products[0].name : 'Подобрали для вас')
  const interactive =
    products.length === 1
      ? { type: 'product', body: { text: body }, action: { catalog_id: account.catalogId, product_retailer_id: retailerId(products[0]) } }
      : {
          type: 'product_list',
          header: { type: 'text', text: 'Каталог' },
          body: { text: body },
          action: { catalog_id: account.catalogId, sections: [{ title: 'Товары', product_items: products.map((p) => ({ product_retailer_id: retailerId(p) })) }] },
        }
  const res = (await graph(account, 'POST', `${account.phoneNumberId}/messages`, { messaging_product: 'whatsapp', recipient_type: 'individual', to: contact.waId, type: 'interactive', interactive })) as { messages?: { id: string }[] }
  await db.message.create({
    data: { companyId, whatsappAccountId: account.id, contactId, direction: 'OUTBOUND', type: 'interactive', waMessageId: res.messages?.[0]?.id, status: 'sent', senderId, body: `${body}\n🛍 ${products.map((p) => `${p.name} — ${p.price.toLocaleString('ru-RU')} ₸`).join('\n🛍 ')}` },
  })
  await db.contact.update({ where: { id: contactId }, data: { lastMessageAt: new Date() } })
  await markWaitingClient(contactId)
}

type OrderItem = { product_retailer_id?: string; quantity?: number; item_price?: number; currency?: string }

// Корзина клиента из каталога WhatsApp (webhook type=order): позиции открытой сделки (или новая сделка) и заметка.
// Возвращает текст для сообщения в переписке.
export async function handleWaOrder(companyId: string, contactId: string, messageId: string, order: { catalog_id?: string; text?: string; product_items?: OrderItem[] }) {
  const items = (order.product_items ?? []).slice(0, 100)
  const ids = items.map((i) => String(i.product_retailer_id ?? ''))
  const products = await db.product.findMany({ where: { companyId, OR: [{ sku: { in: ids } }, { id: { in: ids } }] } })
  const lines = items.map((i) => {
    const rid = String(i.product_retailer_id ?? '')
    const p = products.find((x) => retailerId(x) === rid || x.id === rid)
    const qty = Number(i.quantity) || 1
    const price = Math.round(Number(i.item_price) || p?.price || 0)
    return { productId: p?.id ?? null, name: p?.name ?? `Товар ${rid}`, qty, price, unit: p?.unit ?? 'шт' }
  })
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0)
  const text = [`🛒 Заказ из каталога WhatsApp на ${total.toLocaleString('ru-RU')} ₸`, ...lines.map((l) => `• ${l.name} × ${l.qty} — ${(l.qty * l.price).toLocaleString('ru-RU')} ₸`), order.text ? `Комментарий: ${order.text}` : ''].filter(Boolean).join('\n')
  await db.message.update({ where: { id: messageId }, data: { body: text } })

  let deal = await db.deal.findFirst({ where: { contactId, isWorkingChat: false, pipelineStage: { isWon: false, isLost: false } }, orderBy: { createdAt: 'desc' } })
  if (!deal) {
    const stage = await firstStageFor(companyId)
    if (!stage) return text
    const contact = await db.contact.findUnique({ where: { id: contactId }, select: { name: true, waId: true } })
    const assigneeId = await pickAssignee(companyId)
    deal = await db.deal.create({ data: { companyId, contactId, title: contact?.name || `+${contact?.waId}`, stageId: stage.id, source: 'Каталог WhatsApp', channel: 'WhatsApp', assigneeId, assignedAt: assigneeId ? new Date() : null } })
    onDealCreated(deal.id)
  }
  const existing = await db.dealItem.count({ where: { dealId: deal.id } })
  if (lines.length) {
    await db.dealItem.createMany({ data: lines.map((l, i) => ({ dealId: deal!.id, productId: l.productId, name: l.name, qty: l.qty, unit: l.unit, price: l.price, order: existing + i })) })
    const all = await db.dealItem.findMany({ where: { dealId: deal.id } })
    await db.deal.update({ where: { id: deal.id }, data: { budget: all.reduce((s, i) => s + Math.round(i.qty * i.price), 0) } })
  }
  await db.dealNote.create({ data: { dealId: deal.id, text } })
  return text
}
