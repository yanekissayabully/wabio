import { db } from '@/lib/db'

// «Корзина» вместо тарифов (этап 1: учёт и ограничения, без приёма платежей — оплату и срок выставляет администратор
// платформы в /admin). Режимы компании:
//   LEGACY — прежние клиенты: без лимитов и блокировок, всё доступно;
//   BASKET + пробный период — всё доступно без лимитов;
//   BASKET + оплачено (paidUntil в будущем) — действуют лимиты на места и опции из корзины;
//   Состав оплаченной корзины бывает двух видов (parseBasket): новый тариф и прежний, с ценой за место;
//   BASKET без пробного периода и оплаты — только предупреждение (ничего не блокируем, пока нет приёма платежей).
export * from '@/lib/billing-catalog'
import { OLD_LIMITS_PER_SEAT, featureName, hasFeature, parseBasket, type Basket, type Feature } from '@/lib/billing-catalog'

export type BillingState = 'legacy' | 'trial' | 'paid' | 'expired'

export type Billing = {
  state: BillingState
  seats: number
  basket: Basket
  trialEndsAt: string | null
  paidUntil: string | null
  daysLeft: number | null // до конца пробного периода или оплаты
}

export async function getBilling(companyId: string, now = new Date()): Promise<Billing> {
  const c = await db.company.findUnique({ where: { id: companyId }, select: { billingMode: true, trialEndsAt: true, paidUntil: true, paidSeats: true, addons: true } })
  if (!c || c.billingMode === 'LEGACY') return { state: 'legacy', seats: 0, basket: { plan: 'new', items: {} }, trialEndsAt: null, paidUntil: null, daysLeft: null }
  const paid = !!c.paidUntil && c.paidUntil > now
  const trial = !paid && !!c.trialEndsAt && c.trialEndsAt > now
  const end = paid ? c.paidUntil : trial ? c.trialEndsAt : null
  return {
    state: paid ? 'paid' : trial ? 'trial' : 'expired',
    seats: Math.max(1, c.paidSeats),
    // Кто ещё не платил, будет платить по новым ценам; прежний тариф остаётся только у действующей оплаты.
    basket: paid || c.addons.includes('base') ? parseBasket(c.addons) : { plan: 'new', items: {} },
    trialEndsAt: c.trialEndsAt?.toISOString() ?? null,
    paidUntil: c.paidUntil?.toISOString() ?? null,
    daysLeft: end ? Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86_400_000)) : null,
  }
}

export type Usage = { users: number; pendingInvites: number; contacts: number; openDeals: number; customFields: number }

export async function getUsage(companyId: string): Promise<Usage> {
  const [users, pendingInvites, contacts, openDeals, contactFields, dealFields] = await Promise.all([
    db.user.count({ where: { companyId } }),
    db.invite.count({ where: { companyId, acceptedAt: null } }),
    db.contact.count({ where: { companyId } }),
    db.deal.count({ where: { companyId, pipelineStage: { isWon: false, isLost: false }, isWorkingChat: false } }),
    db.contactCustomField.count({ where: { companyId } }),
    db.dealCustomField.count({ where: { companyId } }),
  ])
  return { users, pendingInvites, contacts, openDeals, customFields: contactFields + dealFields }
}

// null — без лимитов. В новом тарифе ограничены только места: размер базы клиентов на цену не влияет.
export type Limits = { seats: number; contacts: number | null; openDeals: number | null; customFields: number | null } | null

export function limitsFor(b: Billing): Limits {
  if (b.state !== 'paid') return null
  if (b.basket.plan === 'new') return { seats: b.seats, contacts: null, openDeals: null, customFields: null }
  return { seats: b.seats, contacts: OLD_LIMITS_PER_SEAT.contacts * b.seats, openDeals: OLD_LIMITS_PER_SEAT.openDeals * b.seats, customFields: OLD_LIMITS_PER_SEAT.customFields * b.seats }
}

const blocked = (error: string, message: string) => Response.json({ error, message }, { status: 402 })

// Если раздел не оплачен — возвращает готовый ответ 402, иначе null. Проверяется только при действующей оплате.
export async function gateAddon(companyId: string, feature: Feature): Promise<Response | null> {
  const b = await getBilling(companyId)
  if (b.state !== 'paid' || hasFeature(b.basket, feature)) return null
  return blocked('addon_required', `Опция «${featureName(b.basket, feature)}» не подключена. Напишите в поддержку, чтобы добавить её в тариф.`)
}

const LIMIT_TEXT = {
  seats: 'Все оплаченные места заняты',
  contacts: 'Достигнут лимит контактов',
  openDeals: 'Достигнут лимит открытых сделок',
  customFields: 'Достигнут лимит пользовательских полей',
} as const

// Проверка перед добавлением (adding — сколько единиц добавляется). Лимит считается только при действующей оплате.
export async function gateLimit(companyId: string, kind: keyof typeof LIMIT_TEXT, adding = 1): Promise<Response | null> {
  const b = await getBilling(companyId)
  const limits = limitsFor(b)
  const max = limits?.[kind] ?? null
  if (max === null) return null
  const usage = await getUsage(companyId)
  const used = kind === 'seats' ? usage.users + usage.pendingInvites : usage[kind]
  if (used + adding <= max) return null
  return blocked('limit_reached', `${LIMIT_TEXT[kind]} (${used} из ${max}). Напишите в поддержку, чтобы расширить тариф.`)
}
