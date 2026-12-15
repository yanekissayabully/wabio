// Каталог цен без доступа к базе — его можно импортировать и в клиентских компонентах (сайт, админка).
// Цены — предложение от декабря 2026: базовая команда + агенты, каналы и места. ₸ в месяц, без НДС.

export const BASE_PRICE = 29900 // базовая команда, 1 место и 1 номер WhatsApp внутри
export const EXTRA_SEAT_PRICE = 6900 // каждое место после первого
export const SETUP_PRICE = 29900 // подключение под ключ, один раз
export const BASE_STORAGE_GB = 10
export const YEARLY_DISCOUNT = 0.2
export const TRIAL_DAYS = 3

// Срок оплаты: за 3 месяца вперёд подключение бесплатно, за 12 — ещё и скидка на всё.
export const TERMS = [
  { months: 1, freeSetup: false, discount: 0 },
  { months: 3, freeSetup: true, discount: 0 },
  { months: 12, freeSetup: true, discount: YEARLY_DISCOUNT },
] as const

// Что добавляется к базе. Три вида: flat — одна цена; tiers — цена по объёму (limit 0 — без лимита);
// qty — цена за штуку (аккаунт, номер, 10 ГБ).
type Group = 'sales' | 'money' | 'quality' | 'channels' | 'service'
type Tier = { limit: number; price: number }
export type Item = { name: string; group: Group } & ({ kind: 'flat'; price: number } | { kind: 'tiers'; unit: 'dialogs' | 'messages' | 'events'; tiers: readonly Tier[] } | { kind: 'qty'; price: number })

const item = <T extends Item>(i: T): Item => i
export const ITEMS = {
  seller: item({ name: 'Продавец', group: 'sales', kind: 'tiers', unit: 'dialogs', tiers: [{ limit: 500, price: 29900 }, { limit: 1500, price: 49900 }, { limit: 3000, price: 79900 }] }),
  repeat: item({ name: 'Агент повторных продаж', group: 'sales', kind: 'tiers', unit: 'messages', tiers: [{ limit: 1000, price: 9900 }, { limit: 5000, price: 24900 }, { limit: 15000, price: 49900 }, { limit: 50000, price: 99900 }] }),
  assistant: item({ name: 'Ассистент менеджера', group: 'sales', kind: 'flat', price: 5900 }),
  cashier: item({ name: 'Кассир', group: 'money', kind: 'flat', price: 12900 }),
  kaspi: item({ name: 'Kaspi-приёмщик', group: 'money', kind: 'flat', price: 9900 }),
  targetolog: item({ name: 'Таргетолог', group: 'money', kind: 'tiers', unit: 'events', tiers: [{ limit: 500, price: 24900 }, { limit: 2000, price: 49900 }, { limit: 0, price: 89900 }] }),
  coach: item({ name: 'Наставник', group: 'quality', kind: 'tiers', unit: 'dialogs', tiers: [{ limit: 300, price: 9900 }, { limit: 1000, price: 24900 }, { limit: 3000, price: 59900 }] }),
  instagram: item({ name: 'Instagram', group: 'channels', kind: 'qty', price: 11900 }),
  telegram: item({ name: 'Telegram', group: 'channels', kind: 'flat', price: 11900 }),
  waNumber: item({ name: 'Ещё один номер WhatsApp', group: 'channels', kind: 'qty', price: 16900 }),
  manager: item({ name: 'Персональный менеджер WABIO', group: 'service', kind: 'flat', price: 19900 }),
  files: item({ name: '+10 ГБ для фото и видео', group: 'service', kind: 'qty', price: 4900 }),
}
export type ItemKey = keyof typeof ITEMS
export const ITEM_KEYS = Object.keys(ITEMS) as ItemKey[]
export const GROUPS = ['sales', 'money', 'quality', 'channels', 'service'] as const satisfies readonly Group[]
const MAX_QTY = 50

// Выбранный состав: flat — 1, tiers — объём (limit), qty — количество.
export type Selection = Partial<Record<ItemKey, number>>

export const isValidChoice = (key: ItemKey, n: number) => {
  const i = ITEMS[key]
  if (i.kind === 'flat') return n === 1
  if (i.kind === 'qty') return Number.isInteger(n) && n >= 1 && n <= MAX_QTY
  return i.tiers.some((t) => t.limit === n)
}
export function itemPrice(key: ItemKey, n: number): number {
  const i = ITEMS[key]
  if (i.kind === 'flat') return i.price
  if (i.kind === 'qty') return i.price * n
  return i.tiers.find((t) => t.limit === n)?.price ?? 0
}
// Выбор по умолчанию и цена «от» — самый маленький объём.
export const defaultChoice = (key: ItemKey) => {
  const i = ITEMS[key]
  return i.kind === 'tiers' ? i.tiers[0].limit : 1
}
export const priceFrom = (key: ItemKey) => itemPrice(key, defaultChoice(key))
export const selectedKeys = (s: Selection) => ITEM_KEYS.filter((k) => s[k] !== undefined)

export const basketPrice = (seats: number, s: Selection) =>
  BASE_PRICE + Math.max(0, seats - 1) * EXTRA_SEAT_PRICE + selectedKeys(s).reduce((sum, k) => sum + itemPrice(k, s[k]!), 0)

// Примеры сборки для сайта: блок тарифов на главной и быстрый выбор в калькуляторе.
export const PRESETS: { key: 'shop' | 'flow' | 'network'; seats: number; items: Selection }[] = [
  { key: 'shop', seats: 2, items: { instagram: 1 } },
  { key: 'flow', seats: 5, items: { instagram: 1, seller: 500, cashier: 1 } },
  { key: 'network', seats: 10, items: { waNumber: 2, instagram: 1, seller: 1500, cashier: 1, manager: 1 } },
]

// ── Прежний тариф (до декабря 2026): цена за место и опции. На сайте его нет, но оплаченные по нему компании
// остаются на своих ценах и со своим доступом. ──
export const OLD_PRICE_PER_SEAT = 4900
export const OLD_LIMITS_PER_SEAT = { contacts: 5000, openDeals: 1000, customFields: 50 } as const
export const OLD_ADDONS = {
  broadcasts: { name: 'Рассылки', price: 4900 },
  bots: { name: 'Боты и цепочки', price: 9900 },
  automation: { name: 'Автоматизации', price: 7900 },
  analytics: { name: 'Аналитика', price: 4900 },
  distribution: { name: 'Распределение чатов', price: 2900 },
  activityLog: { name: 'Журнал действий', price: 2900 },
  ads: { name: 'Meta Ads (CAPI)', price: 9900 },
  loyalty: { name: 'Лояльность', price: 1900 },
  support: { name: 'Приоритетная поддержка', price: 19900 },
  storage: { name: '+10 ГБ файлов', price: 2900 },
} as const
export type OldAddonKey = keyof typeof OLD_ADDONS
const isOldAddon = (v: string): v is OldAddonKey => Object.hasOwn(OLD_ADDONS, v)

// ── Состав в базе (Company.addons — список строк) ──
// Новый тариф: 'base' и строки вида 'seller:1500'. Прежний: ключи опций без 'base'.
export type Basket = { plan: 'new'; items: Selection } | { plan: 'old'; addons: OldAddonKey[] }

export function parseBasket(entries: readonly string[]): Basket {
  if (!entries.includes('base')) return { plan: 'old', addons: entries.filter(isOldAddon) }
  const items: Selection = {}
  for (const e of entries) {
    const [key, n] = e.split(':')
    if (Object.hasOwn(ITEMS, key) && isValidChoice(key as ItemKey, Number(n))) items[key as ItemKey] = Number(n)
  }
  return { plan: 'new', items }
}
export const encodeBasket = (b: Basket): string[] => (b.plan === 'old' ? [...b.addons] : ['base', ...selectedKeys(b.items).map((k) => `${k}:${b.items[k]}`)])

export const planPrice = (seats: number, b: Basket) =>
  b.plan === 'new' ? basketPrice(seats, b.items) : seats * OLD_PRICE_PER_SEAT + b.addons.reduce((s, a) => s + OLD_ADDONS[a].price, 0)

// ── Разделы продукта, которые открываются оплатой ──
// null — в новом тарифе раздел входит в базу; иначе нужен указанный агент.
export const FEATURES = { broadcasts: 'repeat', ads: 'targetolog', bots: null, automation: null, analytics: null, distribution: null, activityLog: null } as const satisfies Record<string, ItemKey | null>
export type Feature = keyof typeof FEATURES

export function hasFeature(b: Basket, f: Feature): boolean {
  if (b.plan === 'old') return b.addons.includes(f)
  const need = FEATURES[f]
  return need === null || b.items[need] !== undefined
}
export function featureName(b: Basket, f: Feature): string {
  const need = FEATURES[f]
  return b.plan === 'new' && need ? ITEMS[need].name : OLD_ADDONS[f].name
}
