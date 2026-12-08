// Каталог корзины без доступа к базе — его можно импортировать и в клиентских компонентах (админка).
export const BASE_PRICE_PER_SEAT = 4900 // ₸ в месяц за пользователя
export const YEARLY_DISCOUNT = 0.2
export const TRIAL_DAYS = 3

// Опции корзины. gated — включается проверкой в коде; остальные пока только фиксируются как купленные.
export const ADDONS = {
  broadcasts: { name: 'Рассылки', price: 4900, gated: true },
  bots: { name: 'Боты и цепочки', price: 9900, gated: true },
  automation: { name: 'Автоматизации', price: 7900, gated: true },
  analytics: { name: 'Аналитика', price: 4900, gated: true },
  distribution: { name: 'Распределение чатов', price: 2900, gated: true },
  activityLog: { name: 'Журнал действий', price: 2900, gated: true },
  ads: { name: 'Meta Ads (CAPI)', price: 9900, gated: true },
  loyalty: { name: 'Лояльность', price: 1900, gated: false },
  support: { name: 'Приоритетная поддержка', price: 19900, gated: false },
  storage: { name: '+10 ГБ файлов', price: 2900, gated: false },
} as const
export type AddonKey = keyof typeof ADDONS
export const isAddonKey = (v: unknown): v is AddonKey => typeof v === 'string' && v in ADDONS

// Лимиты на одно оплаченное место.
export const LIMITS_PER_SEAT = { contacts: 5000, openDeals: 1000, customFields: 50 } as const

// Готовые наборы для сайта (калькулятор на /pricing и блок тарифов на главной). Это не отдельные тарифы, а
// заполненная корзина: та же цена за место и те же опции, что считает продукт (lib/billing.ts → monthlyPrice).
export const PRESETS = [
  { key: 'start', seats: 1, addons: [] as AddonKey[] },
  { key: 'sales', seats: 3, addons: ['broadcasts', 'automation', 'analytics'] as AddonKey[] },
  { key: 'team', seats: 8, addons: ['broadcasts', 'bots', 'automation', 'analytics', 'distribution', 'activityLog'] as AddonKey[] },
] as const

export const basketPrice = (seats: number, addons: readonly AddonKey[]) => seats * BASE_PRICE_PER_SEAT + addons.reduce((s, a) => s + ADDONS[a].price, 0)
