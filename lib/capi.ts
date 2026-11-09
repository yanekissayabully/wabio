import crypto from 'crypto'
import { db } from '@/lib/db'

// Meta Conversions API для Click-to-WhatsApp (Business Messaging).
//
// "Обратно" (из Meta к нам): входящее сообщение от клиента, который пришёл с
// рекламы, содержит referral.ctwa_clid — сохраняем у контакта (см. referralData).
// "Туда" (от нас в Meta): когда сделка попадает в этап, привязанный к событию
// (CapiSettings.stageEvents), отправляем это событие вместе с ctwa_clid клиента,
// чтобы Meta связала продажу/квалификацию с конкретным рекламным кликом.
//
// Токен и WABA берём у подключённого WhatsApp-номера (тот же токен, что при
// подключении через Embedded Signup) — у него должно быть разрешение
// whatsapp_business_manage_events. Дедупликацию Meta не делает, поэтому одно
// и то же событие по одной сделке не отправляем повторно (см. dispatchStageEvent).
const GRAPH_VERSION = process.env.META_CAPI_GRAPH_VERSION || 'v27.0'

// События, допустимые для business messaging (по документации Meta).
export const CAPI_EVENTS = [
  'LeadSubmitted',
  'QualifiedLead',
  'InitiateCheckout',
  'AddToCart',
  'ViewContent',
  'Purchase',
  'OrderCreated',
  'OrderShipped',
  'OrderDelivered',
  'OrderCanceled',
  'OrderReturned',
  'CartAbandoned',
  'RatingProvided',
  'ReviewProvided',
] as const
export type CapiEventName = (typeof CAPI_EVENTS)[number]

export function isCapiEvent(name: unknown): name is CapiEventName {
  return typeof name === 'string' && (CAPI_EVENTS as readonly string[]).includes(name)
}

// К каким событиям добавляем сумму сделки (бюджет) и валюту.
const VALUE_EVENTS = new Set<string>(['Purchase', 'InitiateCheckout', 'AddToCart', 'OrderCreated', 'OrderShipped', 'OrderDelivered'])

// Из объекта referral входящего сообщения — поля контакта. null, если из
// рекламы ничего полезного нет (referral бывает частичным — только source_url).
export function referralData(ref: any, timestampSec: number) {
  if (!ref || typeof ref !== 'object') return null
  const clid = typeof ref.ctwa_clid === 'string' && ref.ctwa_clid ? ref.ctwa_clid : null
  const sourceId = typeof ref.source_id === 'string' ? ref.source_id : null
  if (!clid && !sourceId) return null
  return {
    ...(clid ? { ctwaClid: clid } : {}),
    ...(sourceId ? { adSourceId: sourceId } : {}),
    adSourceType: typeof ref.source_type === 'string' ? ref.source_type : null,
    adHeadline: typeof ref.headline === 'string' ? ref.headline : null,
    adSourceUrl: typeof ref.source_url === 'string' ? ref.source_url : null,
    adClickAt: new Date(timestampSec * 1000),
  }
}

type Account = { id: string; wabaId: string; accessToken: string | null }
type Settings = { companyId: string; datasetId: string | null; testEventCode: string | null; currency: string }

async function accountForContact(companyId: string, contactId: string | null): Promise<Account | null> {
  if (contactId) {
    const last = await db.message.findFirst({ where: { contactId }, orderBy: { createdAt: 'desc' }, select: { whatsappAccountId: true } })
    if (last?.whatsappAccountId) {
      const acc = await db.whatsAppAccount.findUnique({ where: { id: last.whatsappAccountId } })
      if (acc?.accessToken) return acc
    }
  }
  return db.whatsAppAccount.findFirst({ where: { companyId, status: 'ACTIVE', accessToken: { not: null } }, orderBy: { createdAt: 'asc' } })
}

function graphError(json: any, fallback: string): string {
  return json?.error?.message ? `${json.error.message}${json.error.code ? ` (code ${json.error.code})` : ''}` : fallback
}

// ID датасета у WhatsApp-аккаунта: Meta отдаёт существующий или создаёт новый.
export async function resolveDatasetId(account: Account): Promise<{ ok: true; datasetId: string } | { ok: false; error: string }> {
  if (!account.accessToken) return { ok: false, error: 'У номера нет токена доступа — подключите WhatsApp заново' }
  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${account.wabaId}/dataset`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(10000),
    })
    const json = await res.json().catch(() => null)
    const id = json?.id ?? json?.dataset_id
    if (!res.ok || !id) return { ok: false, error: graphError(json, `HTTP ${res.status}`) }
    return { ok: true, datasetId: String(id) }
  } catch (e) {
    return { ok: false, error: `Нет ответа от Meta: ${String(e)}` }
  }
}

type PostResult = { ok: boolean; httpStatus: number | null; error: string | null }

async function postEvent(account: Account, settings: Settings, datasetId: string, item: Record<string, unknown>): Promise<PostResult> {
  const body: Record<string, unknown> = { data: [item], partner_agent: 'Wabio' }
  if (settings.testEventCode) body.test_event_code = settings.testEventCode
  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${datasetId}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${account.accessToken}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok) return { ok: false, httpStatus: res.status, error: graphError(json, `HTTP ${res.status}`) }
    return { ok: true, httpStatus: res.status, error: null }
  } catch (e) {
    return { ok: false, httpStatus: null, error: `Нет ответа от Meta: ${String(e)}` }
  }
}

async function getDatasetId(settings: Settings, account: Account): Promise<{ datasetId: string } | { error: string }> {
  if (settings.datasetId) return { datasetId: settings.datasetId }
  const resolved = await resolveDatasetId(account)
  if (!resolved.ok) return { error: `Не удалось получить датасет: ${resolved.error}` }
  await db.capiSettings.update({ where: { companyId: settings.companyId }, data: { datasetId: resolved.datasetId } })
  return { datasetId: resolved.datasetId }
}

// Собирает событие, отправляет и пишет результат в журнал.
async function sendEvent(opts: {
  settings: Settings
  dealId: string | null
  contactId: string | null
  eventName: CapiEventName
  ctwaClid: string
  value: number | null
}) {
  const { settings } = opts
  const eventId = crypto.randomUUID()
  const log = (status: 'SENT' | 'FAILED', extra: { error?: string | null; httpStatus?: number | null; payload?: object }) =>
    db.capiEvent.create({
      data: {
        companyId: settings.companyId,
        dealId: opts.dealId,
        contactId: opts.contactId,
        eventName: opts.eventName,
        eventId,
        status,
        error: extra.error ?? null,
        httpStatus: extra.httpStatus ?? null,
        payload: extra.payload as any,
      },
    })

  const account = await accountForContact(settings.companyId, opts.contactId)
  if (!account) return log('FAILED', { error: 'Нет подключённого WhatsApp-номера с токеном доступа' })
  const ds = await getDatasetId(settings, account)
  if ('error' in ds) return log('FAILED', { error: ds.error })

  const item: Record<string, unknown> = {
    event_name: opts.eventName,
    event_time: Math.floor(Date.now() / 1000),
    event_id: eventId,
    action_source: 'business_messaging',
    messaging_channel: 'whatsapp',
    user_data: { whatsapp_business_account_id: account.wabaId, ctwa_clid: opts.ctwaClid },
  }
  if (VALUE_EVENTS.has(opts.eventName) && opts.value != null) {
    item.custom_data = { currency: settings.currency, value: opts.value }
  }

  const result = await postEvent(account, settings, ds.datasetId, item)
  return log(result.ok ? 'SENT' : 'FAILED', { error: result.error, httpStatus: result.httpStatus, payload: item })
}

// Вызывается после смены этапа сделки (и создания сделки сразу в этапе).
// Никогда не бросает: отправка в Meta не должна ломать работу с воронкой.
export async function dispatchStageEvent(dealId: string) {
  try {
    const deal = await db.deal.findUnique({ where: { id: dealId }, include: { contact: { select: { id: true, ctwaClid: true } } } })
    if (!deal) return
    const settings = await db.capiSettings.findUnique({ where: { companyId: deal.companyId } })
    if (!settings?.enabled) return
    const eventName = (settings.stageEvents as Record<string, string> | null)?.[deal.stageId]
    if (!isCapiEvent(eventName)) return
    // Клиент пришёл не из рекламы Click-to-WhatsApp — Meta нечего привязывать, не шлём.
    if (!deal.contact.ctwaClid) return
    // Это событие по этой сделке уже ушло (сделку двигали туда-сюда) — повторно не шлём.
    if (await db.capiEvent.findFirst({ where: { dealId, eventName, status: 'SENT' }, select: { id: true } })) return
    await sendEvent({ settings, dealId, contactId: deal.contact.id, eventName, ctwaClid: deal.contact.ctwaClid, value: deal.budget })
  } catch (e) {
    console.error('capi dispatch failed:', e)
  }
}

// Тестовое событие с вручную введённым ctwa_clid (из Events Manager / реального
// клика) — чтобы проверить связку без прохода по воронке.
export async function sendTestEvent(companyId: string, input: { ctwaClid: string; eventName: CapiEventName; value: number | null }) {
  const settings = await db.capiSettings.findUnique({ where: { companyId } })
  if (!settings) return { ok: false as const, error: 'Сначала сохраните настройки' }
  const row = await sendEvent({ settings, dealId: null, contactId: null, eventName: input.eventName, ctwaClid: input.ctwaClid, value: input.value })
  return { ok: row.status === 'SENT', error: row.error }
}

// Повтор неудавшегося события из журнала — тем же телом.
export async function retryEvent(companyId: string, id: string) {
  const row = await db.capiEvent.findUnique({ where: { id } })
  if (!row || row.companyId !== companyId) return { ok: false as const, error: 'not_found' }
  if (row.status === 'SENT') return { ok: false as const, error: 'Событие уже отправлено' }
  const settings = await db.capiSettings.findUnique({ where: { companyId } })
  const item = row.payload as Record<string, any> | null
  if (!settings || !item) return { ok: false as const, error: 'Нет данных для повтора' }
  const waba = item.user_data?.whatsapp_business_account_id
  const account = waba ? await db.whatsAppAccount.findUnique({ where: { wabaId: String(waba) } }) : null
  if (!account || account.companyId !== companyId || !account.accessToken) return { ok: false as const, error: 'Номер WhatsApp не найден или нет токена' }
  const ds = await getDatasetId(settings, account)
  if ('error' in ds) return { ok: false as const, error: ds.error }
  const result = await postEvent(account, settings, ds.datasetId, item)
  await db.capiEvent.update({ where: { id }, data: { status: result.ok ? 'SENT' : 'FAILED', error: result.error, httpStatus: result.httpStatus } })
  return { ok: result.ok, error: result.error }
}
