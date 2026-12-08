import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, Check, ChevronDown, Code2, Menu, MessageCircle, Send, ShieldCheck, Sparkles } from 'lucide-react'
import { CookieConsent } from '@/components/cookie-consent'
import { LangSwitch } from '@/components/lang-switch'
import { JsonLd } from '@/components/json-ld'
import { SiteLeadForm } from '@/components/site-lead-form'

export type Locale = 'ru' | 'kk' | 'en'

// Выбор текста по языку сайта: ru — корень, kk — /kk, en — /en.
export const pick = <T,>(locale: Locale, v: { ru: T; kk: T; en: T }) => v[locale]
export const localePrefix = (locale: Locale) => (locale === 'ru' ? '' : `/${locale}`)

export const nav = [['Возможности','/features'],['Тарифы','/pricing'],['Интеграции','/integrations'],['Вабиопедия','/wabiopedia'],['Партнёрам','/partners'],['Блог','/blog']]
const navKk = [['Мүмкіндіктер','/kk/features'],['Тарифтер','/kk/pricing'],['Интеграциялар','/kk/integrations'],['Вабиопедия','/kk/wabiopedia'],['Серіктестерге','/kk/partners'],['Блог','/kk/blog']]
const navEn = [['Features','/en/features'],['Pricing','/en/pricing'],['Integrations','/en/integrations'],['Wabiopedia','/en/wabiopedia'],['Partners','/en/partners'],['Blog','/en/blog']]

export function LogoBadge({size=36}: {size?: number}) {
  return <Image src="/wabio-logo-badge.png" alt="Wabio" width={size} height={size} className="rounded-[11px]" priority />
}

export function Button({children, href='#', outline=false, dark=false}: {children: React.ReactNode; href?: string; outline?: boolean; dark?: boolean}) {
  const cls = outline
    ? 'border border-border bg-card hover:bg-muted active:scale-[0.97]'
    : dark
      ? 'bg-ink text-ink-foreground shadow-[0_10px_28px_-12px_oklch(0.15_0.02_100)] hover:brightness-125 active:scale-[0.97]'
      : 'bg-primary text-primary-foreground shadow-[0_10px_28px_-12px_var(--primary)] hover:brightness-110 active:scale-[0.97]'
  return <Link href={href} className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 ${cls}`}>{children}<ArrowRight className="size-4" /></Link>
}

export function TextLink({children, href='#'}: {children: React.ReactNode; href?: string}) {
  return <Link href={href} className="group inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition-colors">{children}<ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-1" /></Link>
}

export function Eyebrow({children}: {children: React.ReactNode}) {
  return <p className="mb-3 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[.22em] text-primary"><span className="h-px w-5 bg-primary/50" />{children}</p>
}

export function Header({locale='ru'}: {locale?: Locale}) {
  const items = pick(locale, { ru: nav, kk: navKk, en: navEn })
  const home = localePrefix(locale) || '/'
  const t = pick(locale, { kk: { login: 'Кіру', cta: 'WhatsApp қосу' }, ru: { login: 'Войти', cta: 'Подключить WhatsApp' }, en: { login: 'Log in', cta: 'Connect WhatsApp' } })
  return <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-lg">
    <div className="container flex h-20 items-center justify-between gap-6">
      <Link href={home} className="flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight">
        <LogoBadge />
        Wabio
      </Link>
      <nav className="hidden items-center gap-8 text-sm font-medium text-muted-foreground lg:flex">
        {items.map(([label,href])=><Link className="transition-colors hover:text-foreground" href={href} key={href}>{label}</Link>)}
      </nav>
      <div className="hidden items-center gap-3 md:flex">
        <LangSwitch locale={locale} />
        <Link href="/login" className="text-sm font-semibold transition-colors hover:text-primary">{t.login}</Link>
        <Button href="/signup">{t.cta}</Button>
      </div>
      <details className="relative lg:hidden">
        <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-full border border-border"><Menu className="size-5" /></summary>
        <div className="absolute right-0 top-14 flex w-64 flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xl">
          <LangSwitch locale={locale} />
          {items.map(([label,href])=><Link className="rounded-lg px-3 py-2 hover:bg-muted" href={href} key={href}>{label}</Link>)}
          <Link className="rounded-lg px-3 py-2 hover:bg-muted" href="/login">{t.login}</Link>
          <Button href="/signup">{t.cta}</Button>
        </div>
      </details>
    </div>
  </header>
}

export function Footer({locale='ru'}: {locale?: Locale}) {
  const home = localePrefix(locale) || '/'
  const p = localePrefix(locale)
  const t = pick(locale, {
    kk: {
        tagline: 'Өсіп келе жатқан командаларға арналған ресми WhatsApp Business API.',
        product: 'Өнім', features: 'Мүмкіндіктер', pricing: 'Тарифтер', integrations: 'Интеграциялар',
        company: 'Компания', about: 'Біз туралы', blog: 'Блог', contact: 'Байланыс',
        partners: 'Серіктестерге', partnersProgram: 'Бағдарлама', docs: 'Құжаттама',
        legal: 'Заңды ақпарат', terms: 'Оферта', privacy: 'Құпиялылық', dataDeletion: 'Деректерді жою',
        copyright: '© 2026 Wabio. Meta-ның ресми Tech Provider-і.',
      },
    ru: {
        tagline: 'Официальный WhatsApp Business API для команд, которые растут.',
        product: 'Продукт', features: 'Возможности', pricing: 'Тарифы', integrations: 'Интеграции',
        company: 'Компания', about: 'О нас', blog: 'Блог', contact: 'Контакты',
        partners: 'Партнёрам', partnersProgram: 'Программа', docs: 'Документация',
        legal: 'Юридическое', terms: 'Оферта', privacy: 'Конфиденциальность', dataDeletion: 'Удаление данных',
        copyright: '© 2026 Wabio. Официальный Tech Provider Meta.',
      },
    en: {
        tagline: 'The official WhatsApp Business API for growing teams.',
        product: 'Product', features: 'Features', pricing: 'Pricing', integrations: 'Integrations',
        company: 'Company', about: 'About', blog: 'Blog', contact: 'Contact',
        partners: 'Partners', partnersProgram: 'Program', docs: 'Docs',
        legal: 'Legal', terms: 'Terms', privacy: 'Privacy', dataDeletion: 'Data deletion',
        copyright: '© 2026 Wabio. Official Meta Tech Provider.',
      },
  })
  return <footer className="noise border-t border-border/70 bg-ink text-ink-foreground">
    <div className="container grid gap-12 py-16 md:grid-cols-[1.3fr_2fr]">
      <div>
        <Link href={home} className="flex items-center gap-2.5 font-display text-xl font-semibold">
          <LogoBadge />
          Wabio
        </Link>
        <p className="mt-5 max-w-xs text-sm leading-6 text-ink-foreground/55">{t.tagline}</p>
        <div className="mt-7 flex gap-2">{[MessageCircle, Code2, ShieldCheck].map((I,i)=><span key={i} className="grid size-9 place-items-center rounded-[11px] border border-ink-foreground/15 transition-colors hover:border-primary/60 hover:text-primary"><I className="size-4" /></span>)}</div>
      </div>
      <div className="grid grid-cols-2 gap-8 text-sm md:grid-cols-4">
        <div><p className="mb-4 font-display text-xs font-semibold uppercase tracking-widest text-ink-foreground/40">{t.product}</p><div className="flex flex-col gap-3 text-ink-foreground/65">
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/features`}>{t.features}</Link>
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/pricing`}>{t.pricing}</Link>
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/integrations`}>{t.integrations}</Link>
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/wabiopedia`}>{locale === 'en' ? 'Wabiopedia' : 'Вабиопедия'}</Link>
        </div></div>
        <div><p className="mb-4 font-display text-xs font-semibold uppercase tracking-widest text-ink-foreground/40">{t.company}</p><div className="flex flex-col gap-3 text-ink-foreground/65">
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/about`}>{t.about}</Link>
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/blog`}>{t.blog}</Link>
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/contact`}>{t.contact}</Link>
        </div></div>
        <div><p className="mb-4 font-display text-xs font-semibold uppercase tracking-widest text-ink-foreground/40">{t.partners}</p><div className="flex flex-col gap-3 text-ink-foreground/65">
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/partners`}>{t.partnersProgram}</Link>
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/docs`}>{t.docs}</Link>
        </div></div>
        <div><p className="mb-4 font-display text-xs font-semibold uppercase tracking-widest text-ink-foreground/40">{t.legal}</p><div className="flex flex-col gap-3 text-ink-foreground/65">
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/terms`}>{t.terms}</Link>
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/privacy`}>{t.privacy}</Link>
          <Link className="w-fit transition-colors hover:text-primary" href={`${p}/data-deletion`}>{t.dataDeletion}</Link>
        </div></div>
      </div>
    </div>
    <div className="container border-t border-ink-foreground/10 py-5 text-xs text-ink-foreground/40">{t.copyright}</div>
  </footer>
}

// lang на обёртке: корневой <html lang> общий для всех языков, а так читалки экрана и поисковики видят язык страницы.
export function Shell({children, locale='ru', schema}: {children: React.ReactNode; locale?: Locale; schema?: object}) { return <div lang={locale}>{schema && <JsonLd data={schema} />}<Header locale={locale} />{children}<Footer locale={locale} /><CookieConsent locale={locale} /></div> }

export function SectionTitle({eyebrow,title,desc}: {eyebrow?: string; title: string; desc?: string}) {
  return <div className="mx-auto mb-14 max-w-2xl text-center">
    {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
    <h2 className="text-3xl font-semibold tracking-tight md:text-5xl">{title}</h2>
    {desc && <p className="mt-4 text-pretty leading-7 text-muted-foreground">{desc}</p>}
  </div>
}

export function Mockup({type='chat', locale='ru'}: {type?: string; locale?: Locale}) {
  const t = pick(locale, {
    kk: { status: type === 'analytics' ? 'Айлық есеп' : 'Қазір онлайн', conversion: 'Диалогтардың конверсиясы', greet: 'Сәлеметсіз бе! Немен көмектесе аламыз?', reply: 'Сату бөліміне WhatsApp қосқым келеді', done: 'Жарайды, баптауға көмектесемін.', placeholder: 'Хабарлама жазу...' },
    ru: { status: type === 'analytics' ? 'Отчёт за месяц' : 'Сейчас онлайн', conversion: 'Конверсия диалогов', greet: 'Здравствуйте! Чем можем помочь?', reply: 'Хочу подключить WhatsApp для отдела продаж', done: 'Отлично, помогу с настройкой.', placeholder: 'Написать сообщение...' },
    en: { status: type === 'analytics' ? 'Monthly report' : 'Online now', conversion: 'Chat conversion', greet: 'Hello! How can we help?', reply: 'I want to connect WhatsApp for my sales team', done: 'Great, I will help you set it up.', placeholder: 'Write a message...' },
  })
  return <div className="relative mx-auto w-full max-w-[480px] overflow-hidden rounded-[28px] border border-border/70 bg-card p-3 shadow-[0_40px_80px_-32px_oklch(0.19_0.02_95_/_0.35)]">
    <div className="flex items-center justify-between border-b border-border/70 px-3 pb-3 text-xs font-semibold">
      <span className="flex items-center gap-2"><span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/60" /><span className="relative inline-flex size-2 rounded-full bg-primary" /></span>Wabio inbox</span>
      <span className="text-muted-foreground">{t.status}</span>
    </div>
    {type === 'analytics'
      ? <div className="p-4">
          <div className="flex items-end gap-2"><div className="font-display text-4xl font-semibold tabular-nums">84.6%</div><span className="mb-1 rounded-full bg-primary/15 px-2 py-1 text-xs font-semibold text-primary">+12.4%</span></div>
          <p className="mt-1 text-xs text-muted-foreground">{t.conversion}</p>
          <div className="mt-6 flex h-32 items-end gap-2">{[32,46,40,70,55,82,68,92,76,100,88,96].map((n,i)=><div key={i} className="flex-1 rounded-t-sm bg-primary/70" style={{height:`${n}%`}} />)}</div>
        </div>
      : <div className="space-y-3 p-3">
          <div className="flex gap-2"><div className="size-8 rounded-[10px] bg-muted" /><div className="rounded-2xl rounded-tl-sm bg-muted px-3 py-2 text-xs">{t.greet}</div></div>
          <div className="ml-auto max-w-[75%] rounded-2xl rounded-tr-sm bg-primary/15 px-3 py-2 text-xs">{t.reply}</div>
          <div className="flex gap-2"><div className="size-8 rounded-[10px] bg-primary/20" /><div className="rounded-2xl rounded-tl-sm bg-muted px-3 py-2 text-xs">{t.done}</div></div>
          <div className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-xs text-muted-foreground"><span className="flex-1">{t.placeholder}</span><Send className="size-4 text-primary" /></div>
        </div>}
  </div>
}

export const checks = (items: string[]) => <ul className="flex flex-col gap-3 text-sm text-muted-foreground">{items.map(x=><li key={x} className="flex gap-2.5"><span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary/15"><Check className="size-2.5 text-primary" strokeWidth={3} /></span>{x}</li>)}</ul>

export function FeatureCard({icon: Icon, title, text, className='', children}: {icon: React.ElementType; title:string; text:string; className?: string; children?: React.ReactNode}) {
  return <div className={`group relative flex flex-col overflow-hidden rounded-[28px] border border-border/70 bg-card p-7 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_28px_60px_-28px_var(--primary)] ${className}`}>
    <div className="pointer-events-none absolute -right-16 -top-16 size-40 rounded-full bg-primary/0 blur-3xl transition-colors duration-500 group-hover:bg-primary/15" />
    <div className="relative z-10 flex flex-1 flex-col">
      <div className="mb-5 grid size-11 place-items-center rounded-2xl bg-primary/15 text-primary"><Icon className="size-5" /></div>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
      {children}
    </div>
  </div>
}

export function CTA({locale='ru'}: {locale?: Locale}) {
  const t = pick(locale, {
    kk: { title1: 'Бизнеске арналған ', title2: 'WhatsApp', title3: ' ашуға дайынсыз ба?', desc: 'Ресми API-ды қосыңыз және команданызға клиенттермен қарым-қатынас үшін бірыңғай кеңістік беріңіз.', cta1: 'Тегін қосу', cta2: 'Сұрақ қою', href1: '/signup', href2: '/kk/contact' },
    ru: { title1: 'Готовы открыть ', title2: 'WhatsApp', title3: ' для бизнеса?', desc: 'Подключите официальный API и дайте команде единое пространство для общения с клиентами.', cta1: 'Подключить бесплатно', cta2: 'Задать вопрос', href1: '/signup', href2: '/contact' },
    en: { title1: 'Ready to open ', title2: 'WhatsApp', title3: ' for business?', desc: 'Connect the official API and give your team one shared space to talk to customers.', cta1: 'Start free', cta2: 'Ask a question', href1: '/signup', href2: '/en/contact' },
  })
  return <section className="container py-20">
    <div className="noise relative overflow-hidden rounded-[2rem] bg-ink px-6 py-16 text-center text-ink-foreground md:px-16">
      <div className="pointer-events-none absolute left-1/2 top-0 h-[280px] w-[280px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/25 blur-[100px]" />
      <div className="relative z-10">
        <Sparkles className="mx-auto mb-5 size-6 text-primary" />
        <h2 className="text-balance text-3xl font-semibold md:text-5xl">{t.title1}<span className="italic text-primary">{t.title2}</span>{t.title3}</h2>
        <p className="mx-auto mt-4 max-w-xl text-ink-foreground/55">{t.desc}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3"><Button href={t.href1}>{t.cta1}</Button><Button href={t.href2} outline>{t.cta2}</Button></div>
      </div>
    </div>
  </section>
}

export function Form({partner=false, locale='ru'}: {partner?: boolean; locale?: Locale}) {
  return <SiteLeadForm partner={partner} locale={locale} />
}

export function FAQ({items, answer, answers, locale='ru'}: {items: string[]; answer?: string; answers?: string[]; locale?: Locale}) {
  const defaultAnswer = pick(locale, {
    kk: 'Wabio ресми WhatsApp Business API қосуға, диалогтарды команда ішінде бөлуге және жауаптарды автоматтандыруға көмектеседі. Нақты шарттар тарифіңіз бен сценарийіңізге байланысты.',
    ru: 'Wabio помогает подключить официальный WhatsApp Business API, распределить диалоги внутри команды и автоматизировать ответы. Точные условия зависят от вашего тарифа и сценария.',
    en: 'Wabio helps you connect the official WhatsApp Business API, share chats across your team and automate replies. Exact terms depend on your plan and use case.',
  })
  return <div className="mx-auto flex max-w-3xl flex-col">
    {items.map((q,i)=><details key={q} className="group border-b border-border py-5 first:border-t">
      <summary className="flex cursor-pointer list-none items-start gap-4 font-medium">
        <span className="font-display text-sm text-primary/60 tabular-nums">{String(i+1).padStart(2,'0')}</span>
        <span className="flex-1">{q}</span>
        <ChevronDown className="size-5 shrink-0 text-muted-foreground transition group-open:rotate-180" />
      </summary>
      <p className="mt-4 max-w-2xl pl-9 text-sm leading-6 text-muted-foreground">{answers?.[i] || answer || defaultAnswer}</p>
    </details>)}
  </div>
}
