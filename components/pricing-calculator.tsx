'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Minus, Plus } from 'lucide-react'
import { BASE_PRICE, EXTRA_SEAT_PRICE, GROUPS, ITEMS, ITEM_KEYS, PRESETS, SETUP_PRICE, TERMS, TRIAL_DAYS, basketPrice, defaultChoice, itemPrice, priceFrom, selectedKeys, type ItemKey, type Selection } from '@/lib/billing-catalog'
import { BASE_AGENTS, BASE_FEATURES, ITEM_TEXT, PRESET_TEXT, PRICE_NOTE, choiceLabel, money, plural, seatsLabel, tierLabel, type SiteLocale } from '@/lib/pricing-text'

// Калькулятор стоимости на /pricing. Считает ровно как продукт: база + места + агенты и каналы
// (lib/billing-catalog.ts), поэтому цена на сайте и в счёте совпадают.

const TEXT = {
  ru: {
    terms: ['Помесячно', '3 месяца', '12 месяцев'],
    presets: 'Примеры сборки', month: 'мес.', perMonth: 'в месяц', total: 'Итого',
    seats: 'Рабочие места', seatsHint: `Одно место входит в базу, каждое следующее ${money(EXTRA_SEAT_PRICE)} в месяц`,
    base: 'Базовая команда', extraSeats: (n: number) => `Ещё ${n} ${plural(n, ['место', 'места', 'мест'])}`,
    groups: { sales: 'Продажи', money: 'Деньги', quality: 'Качество', channels: 'Каналы связи', service: 'Сервис' },
    from: 'от', each: 'за шт.', setup: 'Подключение под ключ, один раз', free: 'бесплатно',
    prepaid: (months: number, sum: number) => `${money(sum)} одним платежом за ${months} ${plural(months, ['месяц', 'месяца', 'месяцев'])}`,
    saving: (n: number) => `Экономия ${money(n)}`, first: (n: number) => `Первый платёж ${money(n)} вместе с подключением`,
    baseAgents: 'Шесть агентов в базовой команде', baseFeatures: 'И всё, что нужно для работы',
    try: `Попробовать ${TRIAL_DAYS} ${plural(TRIAL_DAYS, ['день', 'дня', 'дней'])} бесплатно`, invoice: 'Запросить счёт', less: 'Меньше', more: 'Больше',
  },
  kk: {
    terms: ['Ай сайын', '3 ай', '12 ай'],
    presets: 'Жинақ үлгілері', month: 'ай', perMonth: 'айына', total: 'Барлығы',
    seats: 'Жұмыс орындары', seatsHint: `Бір орын базаға кіреді, әр келесісі айына ${money(EXTRA_SEAT_PRICE)}`,
    base: 'Базалық команда', extraSeats: (n: number) => `Тағы ${n} орын`,
    groups: { sales: 'Сатылым', money: 'Ақша', quality: 'Сапа', channels: 'Байланыс арналары', service: 'Сервис' },
    from: 'бастап', each: 'данасы', setup: 'Толық қосып беру, бір рет', free: 'тегін',
    prepaid: (months: number, sum: number) => `${months} айға бір төлеммен ${money(sum)}`,
    saving: (n: number) => `Үнем ${money(n)}`, first: (n: number) => `Қосумен бірге алғашқы төлем ${money(n)}`,
    baseAgents: 'Базалық командадағы алты агент', baseFeatures: 'Және жұмысқа қажеттінің бәрі',
    try: `${TRIAL_DAYS} күн тегін көру`, invoice: 'Шот сұрау', less: 'Азайту', more: 'Көбейту',
  },
  en: {
    terms: ['Monthly', '3 months', '12 months'],
    presets: 'Example teams', month: 'mo', perMonth: 'per month', total: 'Total',
    seats: 'Seats', seatsHint: `One seat is in the base, each extra one is ${money(EXTRA_SEAT_PRICE)} a month`,
    base: 'Base team', extraSeats: (n: number) => `${n} extra ${n === 1 ? 'seat' : 'seats'}`,
    groups: { sales: 'Sales', money: 'Money', quality: 'Quality', channels: 'Channels', service: 'Service' },
    from: 'from', each: 'each', setup: 'Turnkey setup, one time', free: 'free',
    prepaid: (months: number, sum: number) => `${money(sum)} in one payment for ${months} months`,
    saving: (n: number) => `You save ${money(n)}`, first: (n: number) => `First payment ${money(n)} including setup`,
    baseAgents: 'Six agents in the base team', baseFeatures: 'Plus everything you need to work',
    try: `Try ${TRIAL_DAYS} days free`, invoice: 'Request an invoice', less: 'Less', more: 'More',
  },
} satisfies Record<SiteLocale, unknown>

const sameItems = (a: Selection, b: Selection) => ITEM_KEYS.every((k) => a[k] === b[k])

function Stepper({ value, min, max, onChange, label, less, more }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; less: string; more: string }) {
  const set = (n: number) => onChange(Math.max(min, Math.min(max, Math.round(n) || min)))
  const button = 'grid size-10 place-items-center rounded-full border border-border transition hover:bg-muted disabled:opacity-40'
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" aria-label={less} disabled={value <= min} onClick={() => set(value - 1)} className={button}><Minus className="size-4" /></button>
      <input aria-label={label} inputMode="numeric" value={value} onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')))} className="h-10 w-14 rounded-xl border border-border bg-background text-center font-semibold tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
      <button type="button" aria-label={more} disabled={value >= max} onClick={() => set(value + 1)} className={button}><Plus className="size-4" /></button>
    </div>
  )
}

export function PricingCalculator({ locale = 'ru' }: { locale?: SiteLocale }) {
  const t = TEXT[locale]
  const [seats, setSeats] = useState(PRESETS[0].seats)
  const [items, setItems] = useState<Selection>(PRESETS[0].items)
  const [termIndex, setTermIndex] = useState(0)

  const term = TERMS[termIndex]
  const full = basketPrice(seats, items)
  const perMonth = full * (1 - term.discount)
  const activePreset = useMemo(() => PRESETS.find((p) => p.seats === seats && sameItems(p.items, items))?.key ?? null, [seats, items])

  const choose = (k: ItemKey, n: number) => setItems((cur) => ({ ...cur, [k]: n }))
  const toggle = (k: ItemKey) =>
    setItems((cur) => {
      if (cur[k] === undefined) return { ...cur, [k]: defaultChoice(k) }
      const next = { ...cur }
      delete next[k]
      return next
    })
  const from = (k: ItemKey) => (ITEMS[k].kind !== 'tiers' ? money(priceFrom(k)) : locale === 'kk' ? `${money(priceFrom(k))} ${t.from}` : `${t.from} ${money(priceFrom(k))}`)

  return (
    <div className="flex flex-col gap-8">
      <div className="mx-auto flex w-fit max-w-full rounded-full border border-border bg-card p-1" role="group">
        {TERMS.map((x, i) => (
          <button key={x.months} type="button" onClick={() => setTermIndex(i)} aria-pressed={i === termIndex} className={`whitespace-nowrap rounded-full px-3.5 py-2 text-sm transition sm:px-5 ${i === termIndex ? 'bg-ink text-ink-foreground' : 'hover:bg-muted'}`}>
            {t.terms[i]}{x.discount > 0 && <span className="text-primary"> −{Math.round(x.discount * 100)}%</span>}
          </button>
        ))}
      </div>

      <div>
        <p className="mb-3 text-sm font-semibold text-muted-foreground">{t.presets}</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {PRESETS.map((p) => {
            const [name, desc] = PRESET_TEXT[p.key][locale]
            const on = activePreset === p.key
            return (
              <button key={p.key} type="button" onClick={() => { setSeats(p.seats); setItems(p.items) }} aria-pressed={on} className={`flex flex-col rounded-[22px] border p-5 text-left transition ${on ? 'border-primary bg-primary/5 ring-2 ring-primary/30' : 'border-border bg-card hover:border-primary/50'}`}>
                <span className="text-lg font-semibold leading-tight">{name}</span>
                <span className="mb-4 mt-1 text-sm text-muted-foreground">{desc}</span>
                <span className="mt-auto font-display text-2xl font-semibold tabular-nums">{money(basketPrice(p.seats, p.items) * (1 - term.discount))}<span className="text-sm font-normal text-muted-foreground"> / {t.month}</span></span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-8 rounded-[28px] border border-border bg-card p-5 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold">{t.seats}</p>
              <p className="text-sm text-muted-foreground">{t.seatsHint}</p>
            </div>
            <Stepper value={seats} min={1} max={100} onChange={setSeats} label={t.seats} less={t.less} more={t.more} />
          </div>

          {GROUPS.map((g) => (
            <div key={g}>
              <p className="mb-3 font-semibold">{t.groups[g]}</p>
              <div className="flex flex-col gap-2">
                {ITEM_KEYS.filter((k) => ITEMS[k].group === g).map((k) => {
                  const i = ITEMS[k]
                  const [name, desc] = ITEM_TEXT[k][locale]
                  const chosen = items[k]
                  const on = chosen !== undefined
                  return (
                    <div key={k} className={`rounded-2xl border transition ${on ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}>
                      <label className="flex cursor-pointer items-start gap-3 p-4">
                        <input type="checkbox" checked={on} onChange={() => toggle(k)} className="peer sr-only" />
                        <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50 ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>{on && <Check className="size-3.5" strokeWidth={3} />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3 text-sm font-semibold"><span>{name}</span><span className={`shrink-0 tabular-nums ${on ? '' : 'text-muted-foreground'}`}>{on ? money(itemPrice(k, chosen)) : from(k)}</span></span>
                          <span className="mt-1 block text-sm leading-5 text-muted-foreground">{desc}</span>
                        </span>
                      </label>
                      {on && i.kind === 'tiers' && (
                        <div className="flex flex-wrap gap-2 px-4 pb-4 sm:pl-12" role="group" aria-label={name}>
                          {i.tiers.map((tier) => (
                            <button key={tier.limit} type="button" aria-pressed={chosen === tier.limit} onClick={() => choose(k, tier.limit)} className={`rounded-xl border px-3 py-2 text-left text-sm transition ${chosen === tier.limit ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary/50'}`}>
                              <span className="block font-semibold">{tierLabel(i.unit, tier.limit, locale)}</span>
                              <span className={`block text-xs tabular-nums ${chosen === tier.limit ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>{money(tier.price)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {on && i.kind === 'qty' && (
                        <div className="flex flex-wrap items-center gap-3 px-4 pb-4 sm:pl-12">
                          <Stepper value={chosen} min={1} max={50} onChange={(n) => choose(k, n)} label={name} less={t.less} more={t.more} />
                          <span className="text-sm tabular-nums text-muted-foreground">{money(i.price)} {t.each}</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <aside className="noise relative flex flex-col overflow-hidden rounded-[28px] bg-ink p-6 text-ink-foreground md:p-8 lg:sticky lg:top-24 lg:self-start">
          <p className="text-sm text-ink-foreground/55">{t.total}</p>
          <p aria-live="polite" className="mt-2 font-display text-4xl font-semibold tabular-nums">{money(perMonth)}</p>
          <p className="text-sm text-ink-foreground/55">{t.perMonth}</p>
          <ul className="my-6 flex flex-col gap-2 border-y border-ink-foreground/10 py-5 text-sm">
            <li className="flex justify-between gap-3"><span className="text-ink-foreground/75">{t.base}</span><span className="shrink-0 tabular-nums">{money(BASE_PRICE)}</span></li>
            {seats > 1 && <li className="flex justify-between gap-3"><span className="text-ink-foreground/75">{t.extraSeats(seats - 1)}</span><span className="shrink-0 tabular-nums">{money((seats - 1) * EXTRA_SEAT_PRICE)}</span></li>}
            {selectedKeys(items).map((k) => <li key={k} className="flex justify-between gap-3"><span className="text-ink-foreground/75">{choiceLabel(k, items[k]!, locale)}</span><span className="shrink-0 tabular-nums">{money(itemPrice(k, items[k]!))}</span></li>)}
            {term.discount > 0 && <li className="flex justify-between gap-3 text-primary"><span>−{Math.round(term.discount * 100)}%</span><span className="shrink-0 tabular-nums">−{money(full - perMonth)}</span></li>}
          </ul>
          <div className="flex justify-between gap-3 text-sm"><span className="text-ink-foreground/75">{t.setup}</span><span className="shrink-0 tabular-nums">{term.freeSetup ? <><s className="mr-2 text-ink-foreground/45">{money(SETUP_PRICE)}</s><span className="text-primary">{t.free}</span></> : money(SETUP_PRICE)}</span></div>
          <p className="mt-3 text-sm text-ink-foreground/75">{term.freeSetup ? t.prepaid(term.months, perMonth * term.months) : t.first(perMonth + SETUP_PRICE)}</p>
          {term.freeSetup && <p className="mt-1 text-sm text-primary">{t.saving((full - perMonth) * term.months + SETUP_PRICE)}</p>}
          <div className="mt-7 flex flex-col gap-2">
            <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110">{t.try}<ArrowRight className="size-4" /></Link>
            <Link href={{ ru: '/contact', kk: '/kk/contact', en: '/en/contact' }[locale]} className="inline-flex items-center justify-center gap-2 rounded-full border border-ink-foreground/20 px-5 py-3 text-sm font-semibold transition hover:bg-ink-foreground/10">{t.invoice}</Link>
          </div>
          <p className="mt-5 text-xs leading-5 text-ink-foreground/55">{PRICE_NOTE[locale]}</p>
        </aside>
      </div>

      <div className="rounded-[28px] border border-border bg-card p-5 md:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-lg font-semibold">{t.baseAgents}</p>
          <p className="text-sm text-muted-foreground">{seatsLabel(1, locale)}, {money(BASE_PRICE)} {t.perMonth}</p>
        </div>
        {[{ list: BASE_AGENTS, title: null }, { list: BASE_FEATURES, title: t.baseFeatures }].map(({ list, title }) => (
          <div key={title ?? 'agents'}>
            {title && <p className="mt-8 font-semibold">{title}</p>}
            <ul className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((f) => (
                <li key={f.ru[0]} className="flex gap-3">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={3} />
                  <span><span className="block text-sm font-semibold">{f[locale][0]}</span><span className="mt-0.5 block text-sm leading-5 text-muted-foreground">{f[locale][1]}</span></span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}
