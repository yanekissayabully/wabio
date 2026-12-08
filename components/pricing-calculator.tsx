'use client'

import { useMemo, useState, type ComponentType } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowRight, BriefcaseBusiness, Check, MessageCircle, Minus, Plus, ShieldCheck, ShoppingBag, Sparkles } from 'lucide-react'
import { ADDONS, BASE_PRICE_PER_SEAT, LIMITS_PER_SEAT, PRESETS, TRIAL_DAYS, YEARLY_DISCOUNT, basketPrice, type AddonKey } from '@/lib/billing-catalog'
import { ADDON_DETAILS, ADDON_TEXT, PRESET_TEXT, baseFeatureGroups, money, plural, type BaseFeatureGroup } from '@/lib/pricing-text'

type Locale = 'ru' | 'kk' | 'en'

const GROUP_ICONS: Record<BaseFeatureGroup['id'], ComponentType<{ className?: string }>> = {
  channels: MessageCircle,
  crm: BriefcaseBusiness,
  ai: Sparkles,
  sales: ShoppingBag,
  team: ShieldCheck,
}

// Калькулятор стоимости на /pricing. Считает ровно как продукт: цена за место × мест + опции (lib/billing-catalog.ts),
// поэтому цена на сайте и в счёте совпадают.

export function pricingText(locale: Locale) {
  return {
    included: {
      kk: [
        'WhatsApp API, Instagram Direct, Telegram-бот және Telegram для бизнеса',
        'CRM: воронкалар, мәмілелер, контактілер, тапсырмалар және «Бүгін»',
        'AI-көмекші, AI-сатушы, AI-бағалау, AI CRM-баптау және мини-қосымшалар',
        'Каталог, WhatsApp каталогы, чатта қол қойылатын құжаттар, Kaspi Магазин және чектер',
        'iOS/Android мобильді қосымшасы, команда рөлдері, импорт/экспорт',
        `Әр орынға ${LIMITS_PER_SEAT.contacts.toLocaleString('ru-RU')} контакт, ${LIMITS_PER_SEAT.openDeals.toLocaleString('ru-RU')} ашық мәміле және ${LIMITS_PER_SEAT.customFields} өріс`,
      ],
      ru: [
        'WhatsApp API, Instagram Direct, Telegram-бот и Telegram для бизнеса',
        'CRM: воронки, сделки, контакты, задачи и экран «Сегодня»',
        'AI-помощник, AI-продавец, AI-оценка, AI-настройка CRM и мини-приложения',
        'Каталог, каталог WhatsApp, документы с подписью в чате, Kaspi Магазин и чеки',
        'Мобильное приложение (iOS/Android), роли команды, импорт/экспорт',
        `На место: до ${LIMITS_PER_SEAT.contacts.toLocaleString('ru-RU')} контактов, ${LIMITS_PER_SEAT.openDeals.toLocaleString('ru-RU')} открытых сделок и ${LIMITS_PER_SEAT.customFields} своих полей`,
      ],
      en: [
        'WhatsApp API, Instagram Direct, Telegram bot & Telegram Business',
        'CRM: pipelines, deals, contacts, tasks & “Today” view',
        'AI assistant, AI sales agent, AI scoring, AI CRM setup & mini-apps',
        'Catalog, WhatsApp catalog, chat-signed documents, Kaspi Store & receipts',
        'Mobile app (iOS/Android), team roles, CSV/Excel import & export',
        `Per seat: up to ${LIMITS_PER_SEAT.contacts.toLocaleString('en-US')} contacts, ${LIMITS_PER_SEAT.openDeals.toLocaleString('en-US')} open deals & ${LIMITS_PER_SEAT.customFields} custom fields`,
      ],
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
  const groups = useMemo(() => baseFeatureGroups(locale), [locale])

  const t = {
    kk: {
      monthly: 'Айлық',
      yearly: 'Жылдық',
      presets: 'Дайын жинақтар',
      seats: 'Қызметкерлер',
      perSeat: `${money(BASE_PRICE_PER_SEAT)} / орын айына`,
      addons: 'Опциялар',
      perMonthShort: 'айына',
      total: 'Барлығы',
      perMonth: 'айына',
      billedYearly: (n: number, save: number) => `Жылына ${money(n)} төленеді · үнем ${money(save)}`,
      base: (n: number) => `${n} орын × ${money(BASE_PRICE_PER_SEAT)}`,
      try: `${TRIAL_DAYS} күн тегін көру`,
      invoice: 'Шот сұрау',
      note: 'Meta шаблон хабарламаларды өз тарифі бойынша бөлек есептейді. Опцияларды кез келген уақытта қосуға және өшіруге болады.',
      included: 'Әр орынға кіреді',
      seeAll: 'Барлық мүмкіндіктер тізімі',
      fullEyebrow: 'Толық функционал',
      baseTitle: 'Базалық тарифке не кіреді',
      baseDesc: `Барлық төмендегі мүмкіндіктер қосымша төлемсіз әрбір төленген орынға (${money(BASE_PRICE_PER_SEAT)} / ай) бірден кіреді.`,
      includedBadge: 'Базаға кіреді',
      addonsTitle: 'Қосылатын опциялар туралы толығырақ',
      addonsDesc: 'Тек командаңызға қажет модульдерді қосыңыз. Кез келген опцияны осы жерден есепке қосып немесе алып тастауға болады.',
      added: 'Есепке қосылды',
      addToCalc: 'Есепке қосу',
    },
    ru: {
      monthly: 'Помесячно',
      yearly: 'За год',
      presets: 'Готовые наборы',
      seats: 'Сотрудники',
      perSeat: `${money(BASE_PRICE_PER_SEAT)} за место в месяц`,
      addons: 'Опции',
      perMonthShort: 'в мес.',
      total: 'Итого',
      perMonth: 'в месяц',
      billedYearly: (n: number, save: number) => `${money(n)} оплатой за год · экономия ${money(save)}`,
      base: (n: number) => `${n} ${plural(n, ['место', 'места', 'мест'])} × ${money(BASE_PRICE_PER_SEAT)}`,
      try: `Попробовать ${TRIAL_DAYS} ${plural(TRIAL_DAYS, ['день', 'дня', 'дней'])} бесплатно`,
      invoice: 'Запросить счёт',
      note: 'Шаблонные сообщения WhatsApp Meta тарифицирует отдельно, по своему прайсу. Опции можно подключать и отключать в любой момент.',
      included: 'В каждое место входит',
      seeAll: 'Весь список возможностей',
      fullEyebrow: 'Полный функционал',
      baseTitle: 'Всё, что входит в базовый тариф',
      baseDesc: `Все перечисленные ниже возможности уже включены в каждое оплаченное место (${money(BASE_PRICE_PER_SEAT)} / мес.) без доплат.`,
      includedBadge: 'Включено в базу',
      addonsTitle: 'Подробно о каждой подключаемой опции',
      addonsDesc: 'Подключайте только нужные модули для вашего отдела. Любую опцию можно сразу добавить в расчёт выше.',
      added: 'В расчёте',
      addToCalc: 'Добавить в расчёт',
    },
    en: {
      monthly: 'Monthly',
      yearly: 'Yearly',
      presets: 'Ready-made bundles',
      seats: 'Team members',
      perSeat: `${money(BASE_PRICE_PER_SEAT)} per seat per month`,
      addons: 'Add-ons',
      perMonthShort: 'mo',
      total: 'Total',
      perMonth: 'per month',
      billedYearly: (n: number, save: number) => `${money(n)} billed yearly · you save ${money(save)}`,
      base: (n: number) => `${n} ${n === 1 ? 'seat' : 'seats'} × ${money(BASE_PRICE_PER_SEAT)}`,
      try: `Try ${TRIAL_DAYS} days free`,
      invoice: 'Request an invoice',
      note: 'Meta bills WhatsApp template messages separately, at its own rates. Add-ons can be switched on and off at any time.',
      included: 'Every seat includes',
      seeAll: 'See full feature list',
      fullEyebrow: 'Full feature breakdown',
      baseTitle: 'Everything included in the base plan',
      baseDesc: `Every feature below is included in each paid seat (${money(BASE_PRICE_PER_SEAT)} / mo) with no extra charge.`,
      includedBadge: 'Included in base',
      addonsTitle: 'Detailed breakdown of every add-on',
      addonsDesc: 'Enable only the modules your team needs. Toggle any add-on below to update your estimate above.',
      added: 'Selected',
      addToCalc: 'Add to estimate',
    },
  }[locale]

  const toggle = (a: AddonKey) => setAddons((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]))
  const pick = (p: (typeof PRESETS)[number]) => {
    setSeats(p.seats)
    setAddons([...p.addons])
  }
  const setSeatCount = (n: number) => setSeats(Math.max(1, Math.min(100, Math.round(n) || 1)))

  return (
    <div className="flex flex-col gap-12">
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
            <a href="#all-features" className="mt-4 inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-primary transition hover:underline">
              {t.seeAll}
              <ArrowDown className="size-3.5" />
            </a>
            <div className="mt-6 flex flex-col gap-2">
              <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110">{t.try}<ArrowRight className="size-4" /></Link>
              <Link href={{ ru: '/contact', kk: '/kk/contact', en: '/en/contact' }[locale]} className="inline-flex items-center justify-center gap-2 rounded-full border border-ink-foreground/20 px-5 py-3 text-sm font-semibold transition hover:bg-ink-foreground/10">{t.invoice}</Link>
            </div>
            <p className="mt-5 text-xs leading-5 text-ink-foreground/45">{t.note}</p>
          </aside>
        </div>
      </div>

      {/* Полный список всех возможностей, входящих в базовый тариф */}
      <section id="all-features" className="scroll-mt-24 pt-6">
        <div className="mb-8 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">{t.fullEyebrow}</p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight md:text-4xl">{t.baseTitle}</h2>
          <p className="mt-3 text-base leading-7 text-muted-foreground">{t.baseDesc}</p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {groups.map((group, idx) => {
            const Icon = GROUP_ICONS[group.id]
            const isFullWidth = groups.length % 2 === 1 && idx === groups.length - 1
            return (
              <div key={group.id} className={`flex flex-col rounded-[28px] border border-border bg-card p-6 md:p-7 ${isFullWidth ? 'lg:col-span-2' : ''}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
                      <Icon className="size-5" />
                    </span>
                    <div>
                      <h3 className="text-lg font-semibold">{group.title}</h3>
                      <p className="mt-0.5 text-sm text-muted-foreground">{group.subtitle}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{t.includedBadge}</span>
                </div>

                <ul className={`mt-5 border-t border-border pt-5 text-sm leading-6 ${isFullWidth ? 'grid grid-cols-1 gap-2.5 lg:grid-cols-2 lg:gap-x-8' : 'flex flex-col gap-2.5'}`}>
                  {group.items.map((item) => (
                    <li key={item} className="flex gap-2.5">
                      <span className="mt-1 grid size-4 shrink-0 place-items-center rounded-full bg-primary/15">
                        <Check className="size-2.5 text-primary" strokeWidth={3} />
                      </span>
                      <span className="text-foreground/85">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </section>

      {/* Подробный разбор всех подключаемых опций */}
      <section className="pt-4">
        <div className="mb-8 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">{t.addons}</p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight md:text-4xl">{t.addonsTitle}</h2>
          <p className="mt-3 text-base leading-7 text-muted-foreground">{t.addonsDesc}</p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(Object.keys(ADDONS) as AddonKey[]).map((key) => {
            const [name, desc] = ADDON_TEXT[key][locale]
            const details = ADDON_DETAILS[key][locale]
            const on = addons.includes(key)
            const addonPrice = ADDONS[key].price * (yearly ? 1 - YEARLY_DISCOUNT : 1)
            return (
              <div key={key} className={`flex flex-col rounded-[24px] border p-6 transition ${on ? 'border-primary bg-primary/5' : 'border-border bg-card'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold">{name}</h3>
                    <p className="mt-0.5 text-sm text-muted-foreground">{desc}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-lg font-semibold tabular-nums">+{money(addonPrice)}</p>
                    <p className="text-xs text-muted-foreground">/ {t.perMonthShort}</p>
                  </div>
                </div>

                <ul className="mt-4 flex flex-1 flex-col gap-2 border-t border-border/80 pt-4 text-sm leading-6">
                  {details.map((line) => (
                    <li key={line} className="flex gap-2.5">
                      <span className="mt-1 grid size-4 shrink-0 place-items-center rounded-full bg-primary/15">
                        <Check className="size-2.5 text-primary" strokeWidth={3} />
                      </span>
                      <span className="text-foreground/85">{line}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => toggle(key)}
                    aria-pressed={on}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                      on ? 'bg-primary text-primary-foreground' : 'border border-border bg-background hover:border-primary/50 hover:bg-muted'
                    }`}
                  >
                    {on && <Check className="size-3.5" strokeWidth={3} />}
                    {on ? t.added : t.addToCalc}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
