'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type AddonInfo = { name: string; price: number; gated: boolean }
export type BillingInfo = {
  billing: { state: 'legacy' | 'trial' | 'paid' | 'expired'; seats: number; addons: string[]; trialEndsAt: string | null; paidUntil: string | null; daysLeft: number | null }
  usage: { users: number; pendingInvites: number; contacts: number; openDeals: number; customFields: number }
  limits: { seats: number; contacts: number; openDeals: number; customFields: number } | null
  monthly: number | null
  catalog: { basePricePerSeat: number; limitsPerSeat: { contacts: number; openDeals: number; customFields: number }; addons: Record<string, AddonInfo> }
}

// Состояние корзины компании; null, пока грузится или если запрос не удался (тогда ничего не ограничиваем в интерфейсе).
export function useBilling(): BillingInfo | null {
  const [info, setInfo] = useState<BillingInfo | null>(null)
  useEffect(() => {
    let alive = true
    fetch('/api/billing')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setInfo(d))
      .catch(() => null)
    return () => {
      alive = false
    }
  }, [])
  return info
}

const TEXT = {
  ru: {
    title: 'Тариф и оплата',
    legacy: 'У вашей компании действует прежний тариф: без лимитов, все функции доступны.',
    trial: (d: number) => `Пробный период: осталось ${d} дн. Доступны все функции без ограничений.`,
    paid: (d: number) => `Оплата действует ещё ${d} дн.`,
    expired: 'Пробный период закончился. Напишите в поддержку, чтобы подключить тариф. Пока всё продолжает работать.',
    seats: 'Места (пользователи)',
    contacts: 'Контакты',
    openDeals: 'Открытые сделки',
    customFields: 'Пользовательские поля',
    of: 'из',
    addons: 'Опции',
    included: 'подключена',
    notIncluded: 'не подключена',
    base: 'Базовый тариф',
    perSeat: 'за пользователя в месяц',
    perMonth: '₸ в месяц',
    total: 'Итого сейчас',
    contact: 'Чтобы изменить состав корзины или оплатить, напишите в поддержку (кнопка в шапке).',
  },
  kk: {
    title: 'Тариф және төлем',
    legacy: 'Компанияңызда бұрынғы тариф әрекет етеді: шектеусіз, барлық функциялар қолжетімді.',
    trial: (d: number) => `Сынақ мерзімі: ${d} күн қалды. Барлық функциялар шектеусіз қолжетімді.`,
    paid: (d: number) => `Төлем тағы ${d} күн жарамды.`,
    expired: 'Сынақ мерзімі аяқталды. Тарифті қосу үшін қолдау қызметіне жазыңыз. Әзірге бәрі жұмыс істеп тұр.',
    seats: 'Орындар (пайдаланушылар)',
    contacts: 'Контактілер',
    openDeals: 'Ашық мәмілелер',
    customFields: 'Пайдаланушы өрістері',
    of: '/',
    addons: 'Опциялар',
    included: 'қосылған',
    notIncluded: 'қосылмаған',
    base: 'Базалық тариф',
    perSeat: 'бір пайдаланушыға айына',
    perMonth: '₸ айына',
    total: 'Қазір барлығы',
    contact: 'Себетті өзгерту немесе төлеу үшін қолдау қызметіне жазыңыз (жоғарғы жолақтағы түйме).',
  },
  en: {
    title: 'Plan and billing',
    legacy: 'Your company is on a legacy plan: no limits, with all features included.',
    trial: (d: number) => `Trial: ${d} ${d === 1 ? 'day' : 'days'} left. All features are available with no limits.`,
    paid: (d: number) => `Your plan is active for ${d} more ${d === 1 ? 'day' : 'days'}.`,
    expired: 'Your trial has ended. Contact support to choose a plan. Everything will keep working for now.',
    seats: 'Seats (users)',
    contacts: 'Contacts',
    openDeals: 'Open deals',
    customFields: 'Custom fields',
    of: 'of',
    addons: 'Add-ons',
    included: 'enabled',
    notIncluded: 'not enabled',
    base: 'Base plan',
    perSeat: 'per user per month',
    perMonth: '₸ per month',
    total: 'Total due now',
    contact: 'To change your cart or pay, contact support using the button in the header.',
  },
}

export function BillingPanel() {
  const { locale } = useLocale()
  const tx = TEXT[locale]
  const info = useBilling()
  if (!info) return null
  const { billing: b, usage, limits, monthly, catalog } = info
  const fmt = (n: number) => n.toLocaleString(INTL_LOCALE[locale])

  const status =
    b.state === 'legacy' ? tx.legacy : b.state === 'trial' ? tx.trial(b.daysLeft ?? 0) : b.state === 'paid' ? tx.paid(b.daysLeft ?? 0) : tx.expired
  const tone = b.state === 'expired' || (b.state === 'trial' && (b.daysLeft ?? 0) <= 1) ? 'bg-amber-50 text-amber-900 border-amber-200' : 'bg-primary/10 text-foreground border-transparent'

  const rows: { label: string; used: number; max: number | null }[] = [
    { label: tx.seats, used: usage.users + usage.pendingInvites, max: limits?.seats ?? null },
    { label: tx.contacts, used: usage.contacts, max: limits?.contacts ?? null },
    { label: tx.openDeals, used: usage.openDeals, max: limits?.openDeals ?? null },
    { label: tx.customFields, used: usage.customFields, max: limits?.customFields ?? null },
  ]

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{tx.title}</h3>
      <p className={`mt-3 rounded-xl border p-3 text-sm ${tone}`}>{status}</p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.label} className="rounded-2xl border border-border p-4">
            <p className="text-xs text-muted-foreground">{r.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {fmt(r.used)}
              {r.max !== null && <span className="text-sm font-normal text-muted-foreground"> {tx.of} {fmt(r.max)}</span>}
            </p>
            {r.max !== null && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={`h-full ${r.used >= r.max ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${Math.min(100, (r.used / r.max) * 100)}%` }} />
              </div>
            )}
          </div>
        ))}
      </div>

      {b.state !== 'legacy' && (
        <>
          <h4 className="mt-6 text-sm font-semibold">{tx.addons}</h4>
          <ul className="mt-2 divide-y divide-border rounded-2xl border border-border text-sm">
            <li className="flex items-center justify-between gap-3 p-3">
              <span>{tx.base} · {b.seats} × {fmt(catalog.basePricePerSeat)} ₸</span>
              <span className="text-xs text-muted-foreground">{tx.perSeat}</span>
            </li>
            {Object.entries(catalog.addons).map(([key, a]) => {
              const on = b.addons.includes(key)
              return (
                <li key={key} className="flex items-center justify-between gap-3 p-3">
                  <span>{a.name} <span className="text-xs text-muted-foreground">· {fmt(a.price)} {tx.perMonth}</span></span>
                  <span className={`text-xs font-semibold ${on ? 'text-primary' : 'text-muted-foreground'}`}>{on ? tx.included : tx.notIncluded}</span>
                </li>
              )
            })}
          </ul>
          {monthly !== null && b.state === 'paid' && <p className="mt-3 text-sm font-semibold">{tx.total}: {fmt(monthly)} ₸</p>}
          <p className="mt-3 text-xs text-muted-foreground">{tx.contact}</p>
        </>
      )}
    </div>
  )
}

// Обёртка для разделов опций: если опция не оплачена (при действующей оплате), вместо раздела — пояснение.
export function AddonGate({ addon, children }: { addon: string; children: ReactNode }) {
  const info = useBilling()
  const { locale } = useLocale()
  if (info && info.billing.state === 'paid' && !info.billing.addons.includes(addon)) {
    const name = info.catalog.addons[addon]?.name ?? addon
    return (
      <div className="rounded-[28px] border border-border bg-card p-6 text-sm">
        <p className="font-semibold">{name}</p>
        <p className="mt-2 text-muted-foreground">
          {{ kk: 'Бұл опция тарифіңізге қосылмаған. Қосу үшін қолдау қызметіне жазыңыз.', ru: 'Эта опция не подключена к вашему тарифу. Напишите в поддержку, чтобы добавить её.', en: 'This add-on is not included in your plan. Message support to add it.' }[locale]}
        </p>
      </div>
    )
  }
  return <>{children}</>
}
