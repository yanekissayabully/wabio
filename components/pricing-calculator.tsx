'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Minus, Plus } from 'lucide-react'
import { ADDONS, BASE_PRICE_PER_SEAT, LIMITS_PER_SEAT, PRESETS, TRIAL_DAYS, YEARLY_DISCOUNT, basketPrice, type AddonKey } from '@/lib/billing-catalog'
import { ADDON_TEXT, BASE_FEATURES, PRESET_TEXT, money, plural } from '@/lib/pricing-text'

type Locale = 'ru' | 'kk' | 'en'

// Калькулятор стоимости на /pricing. Считает ровно как продукт: цена за место × мест + опции (lib/billing-catalog.ts),
// поэтому цена на сайте и в счёте совпадают.

export function pricingText(locale: Locale) {
  return {
    included: {
      kk: ['WhatsApp ресми API, Instagram және Telegram бір терезеде', 'CRM: мәмілелер, воронкалар, тапсырмалар', 'Үлгілер мен жылдам жауаптар', 'Тауарлар каталогы, шоттар мен Kaspi дүкені', `Әр орынға ${LIMITS_PER_SEAT.contacts.toLocaleString('ru-RU')} контакт және ${LIMITS_PER_SEAT.openDeals.toLocaleString('ru-RU')} ашық мәміле`],
      ru: ['Официальный WhatsApp API, Instagram и Telegram в одном окне', 'CRM: сделки, воронки, задачи', 'Шаблоны и быстрые ответы', 'Каталог товаров, счета и магазин Kaspi', `До ${LIMITS_PER_SEAT.contacts.toLocaleString('ru-RU')} контактов и ${LIMITS_PER_SEAT.openDeals.toLocaleString('ru-RU')} открытых сделок на каждое место`],
      en: ['Official WhatsApp API, Instagram and Telegram in one inbox', 'CRM: deals, pipelines, tasks', 'Templates and quick replies', 'Product catalog, invoices and Kaspi store', `Up to ${LIMITS_PER_SEAT.contacts.toLocaleString('en-US')} contacts and ${LIMITS_PER_SEAT.openDeals.toLocaleString('en-US')} open deals per seat`],
    }[locale],
  }
}

export function PricingCalculator({ locale = 'ru' }: { locale?: Locale }) {
  const [seats, setSeats] = useState<number>(PRESETS[1].seats)
  const [addons, setAddons] = useState<AddonKey[]>([...PRESETS[1].addons])
  const [yearly, setYearly] = useState(false)

  const monthly = basketPrice(seats, addons)
  const perMonth = yearly ? monthly * (1 - YEARLY_DISCOUNT) : monthly
  const activePreset = useMemo(() => PRESETS.find((p) => p.seats === seats && p.addons.length === addons.length && p.addons.every((a) => addons.includes(a)))?.key ?? null, [seats, addons])

  const t = {
    kk: { monthly: 'Айлық', yearly: 'Жылдық', presets: 'Дайын жинақтар', seats: 'Қызметкерлер', perSeat: `${money(BASE_PRICE_PER_SEAT)} / орын айына`, addons: 'Опциялар', includedSection: 'Базалық тарифке кіреді', includedTag: 'Кіреді', perMonthShort: 'айына', total: 'Барлығы', perMonth: 'айына', billedYearly: (n: number, save: number) => `Жылына ${money(n)} төленеді · үнем ${money(save)}`, base: (n: number) => `${n} орын × ${money(BASE_PRICE_PER_SEAT)}`, try: `${TRIAL_DAYS} күн тегін көру`, invoice: 'Шот сұрау', note: 'Meta шаблон хабарламаларды өз тарифі бойынша бөлек есептейді. Опцияларды кез келген уақытта қосуға және өшіруге болады.', included: 'Әр орынға кіреді' },
    ru: { monthly: 'Помесячно', yearly: 'За год', presets: 'Готовые наборы', seats: 'Сотрудники', perSeat: `${money(BASE_PRICE_PER_SEAT)} за место в месяц`, addons: 'Опции', includedSection: 'Уже входит в базовый тариф', includedTag: 'Включено', perMonthShort: 'в мес.', total: 'Итого', perMonth: 'в месяц', billedYearly: (n: number, save: number) => `${money(n)} оплатой за год · экономия ${money(save)}`, base: (n: number) => `${n} ${plural(n, ['место', 'места', 'мест'])} × ${money(BASE_PRICE_PER_SEAT)}`, try: `Попробовать ${TRIAL_DAYS} ${plural(TRIAL_DAYS, ['день', 'дня', 'дней'])} бесплатно`, invoice: 'Запросить счёт', note: 'Шаблонные сообщения WhatsApp Meta тарифицирует отдельно, по своему прайсу. Опции можно подключать и отключать в любой момент.', included: 'В каждое место входит' },
    en: { monthly: 'Monthly', yearly: 'Yearly', presets: 'Ready-made bundles', seats: 'Team members', perSeat: `${money(BASE_PRICE_PER_SEAT)} per seat per month`, addons: 'Add-ons', includedSection: 'Included in the base plan', includedTag: 'Included', perMonthShort: 'mo', total: 'Total', perMonth: 'per month', billedYearly: (n: number, save: number) => `${money(n)} billed yearly · you save ${money(save)}`, base: (n: number) => `${n} ${n === 1 ? 'seat' : 'seats'} × ${money(BASE_PRICE_PER_SEAT)}`, try: `Try ${TRIAL_DAYS} days free`, invoice: 'Request an invoice', note: 'Meta bills WhatsApp template messages separately, at its own rates. Add-ons can be switched on and off at any time.', included: 'Every seat includes' },
  }[locale]

  const toggle = (a: AddonKey) => setAddons((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]))
  const pick = (p: (typeof PRESETS)[number]) => {
    setSeats(p.seats)
    setAddons([...p.addons])
  }
  const setSeatCount = (n: number) => setSeats(Math.max(1, Math.min(100, Math.round(n) || 1)))

  return (
    <div className="flex flex-col gap-8">
      <div className="mx-auto flex w-fit rounded-full border border-border bg-card p-1" role="group">
        <button type="button" onClick={() => setYearly(false)} aria-pressed={!yearly} className={`rounded-full px-5 py-2 text-sm transition ${!yearly ? 'bg-ink text-ink-foreground' : 'hover:bg-muted'}`}>{t.monthly}</button>
        <button type="button" onClick={() => setYearly(true)} aria-pressed={yearly} className={`rounded-full px-5 py-2 text-sm transition ${yearly ? 'bg-ink text-ink-foreground' : 'hover:bg-muted'}`}>{t.yearly} <span className="text-primary">−{Math.round(YEARLY_DISCOUNT * 100)}%</span></button>
      </div>

      <div>
        <p className="mb-3 text-sm font-semibold text-muted-foreground">{t.presets}</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {PRESETS.map((p) => {
            const [name, desc] = PRESET_TEXT[p.key][locale]
            const price = basketPrice(p.seats, p.addons) * (yearly ? 1 - YEARLY_DISCOUNT : 1)
            const on = activePreset === p.key
            return (
              <button key={p.key} type="button" onClick={() => pick(p)} aria-pressed={on} className={`rounded-[22px] border p-5 text-left transition ${on ? 'border-primary bg-primary/5 ring-2 ring-primary/30' : 'border-border bg-card hover:border-primary/50'}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-lg font-semibold">{name}</span>
                  <span className="text-xs text-muted-foreground">{{ kk: `${p.seats} орын`, ru: `${p.seats} ${plural(p.seats, ['место', 'места', 'мест'])}`, en: `${p.seats} ${p.seats === 1 ? 'seat' : 'seats'}` }[locale]}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                <p className="mt-4 font-display text-2xl font-semibold tabular-nums">{money(price)}<span className="text-sm font-normal text-muted-foreground"> / {t.perMonthShort}</span></p>
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-6 rounded-[28px] border border-border bg-card p-6 md:p-8">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-semibold">{t.seats}</p>
                <p className="text-sm text-muted-foreground">{t.perSeat}</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="−1" onClick={() => setSeatCount(seats - 1)} className="grid size-10 place-items-center rounded-full border border-border transition hover:bg-muted"><Minus className="size-4" /></button>
                <input aria-label={t.seats} inputMode="numeric" value={seats} onChange={(e) => setSeatCount(Number(e.target.value.replace(/\D/g, '')))} className="h-10 w-16 rounded-xl border border-border bg-background text-center font-semibold tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
                <button type="button" aria-label="+1" onClick={() => setSeatCount(seats + 1)} className="grid size-10 place-items-center rounded-full border border-border transition hover:bg-muted"><Plus className="size-4" /></button>
              </div>
            </div>
            <input type="range" min={1} max={30} value={Math.min(seats, 30)} onChange={(e) => setSeatCount(Number(e.target.value))} aria-label={t.seats} className="mt-5 w-full accent-[var(--primary)]" />
          </div>

          <div>
            <p className="mb-3 font-semibold">{t.addons}</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(Object.keys(ADDONS) as AddonKey[]).map((a) => {
                const [name, desc] = ADDON_TEXT[a][locale]
                const on = addons.includes(a)
                return (
                  <label key={a} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${on ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}>
                    <input type="checkbox" checked={on} onChange={() => toggle(a)} className="sr-only" />
                    <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>{on && <Check className="size-3.5" strokeWidth={3} />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2 text-sm font-semibold"><span>{name}</span><span className="shrink-0 tabular-nums text-muted-foreground">+{money(ADDONS[a].price)}</span></span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{desc}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>

          <div>
            <p className="mb-3 font-semibold">{t.includedSection}</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BASE_FEATURES.map((f) => {
                const [name, desc] = f[locale]
                return (
                  <div key={name} className="flex items-start gap-3 rounded-2xl border border-primary/40 bg-primary/5 p-3.5">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-primary bg-primary text-primary-foreground"><Check className="size-3.5" strokeWidth={3} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2 text-sm font-semibold"><span>{name}</span><span className="shrink-0 text-xs font-medium text-primary">{t.includedTag}</span></span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{desc}</span>
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <aside className="noise relative flex flex-col overflow-hidden rounded-[28px] bg-ink p-6 text-ink-foreground md:p-8 lg:sticky lg:top-24 lg:self-start">
          <p className="text-sm text-ink-foreground/55">{t.total}</p>
          <p className="mt-2 font-display text-4xl font-semibold tabular-nums">{money(perMonth)}</p>
          <p className="text-sm text-ink-foreground/55">{t.perMonth}</p>
          {yearly && <p className="mt-2 text-sm text-primary">{t.billedYearly(perMonth * 12, monthly * 12 - perMonth * 12)}</p>}
          <ul className="my-6 flex flex-col gap-2 border-y border-ink-foreground/10 py-5 text-sm">
            <li className="flex justify-between gap-3"><span className="text-ink-foreground/75">{t.base(seats)}</span><span className="tabular-nums">{money(seats * BASE_PRICE_PER_SEAT)}</span></li>
            {addons.map((a) => <li key={a} className="flex justify-between gap-3"><span className="text-ink-foreground/75">{ADDON_TEXT[a][locale][0]}</span><span className="tabular-nums">{money(ADDONS[a].price)}</span></li>)}
            {yearly && <li className="flex justify-between gap-3 text-primary"><span>−{Math.round(YEARLY_DISCOUNT * 100)}%</span><span className="tabular-nums">−{money(monthly - perMonth)}</span></li>}
          </ul>
          <p className="mb-3 text-sm font-semibold">{t.included}</p>
          <ul className="flex flex-col gap-2 text-sm">
            {pricingText(locale).included.map((x) => <li key={x} className="flex gap-2.5"><span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary/25"><Check className="size-2.5 text-primary" strokeWidth={3} /></span><span className="text-ink-foreground/75">{x}</span></li>)}
          </ul>
          <div className="mt-7 flex flex-col gap-2">
            <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110">{t.try}<ArrowRight className="size-4" /></Link>
            <Link href={{ ru: '/contact', kk: '/kk/contact', en: '/en/contact' }[locale]} className="inline-flex items-center justify-center gap-2 rounded-full border border-ink-foreground/20 px-5 py-3 text-sm font-semibold transition hover:bg-ink-foreground/10">{t.invoice}</Link>
          </div>
          <p className="mt-5 text-xs leading-5 text-ink-foreground/45">{t.note}</p>
        </aside>
      </div>
    </div>
  )
}
