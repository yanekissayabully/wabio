import Link from 'next/link'
import Image from 'next/image'
import {
  ArrowLeft, ArrowRight, BarChart3, Bot, BookOpen, ChevronRight, HelpCircle,
  Info, KanbanSquare, MessageCircle, Rocket, Settings, UserCircle, Users,
  MessageSquare, Sparkles, Package, LayoutGrid, CreditCard, ShieldCheck,
} from 'lucide-react'
import { Button, Shell } from '@/components/site'
import { WabiopediaSearch } from '@/components/wabiopedia-search'
import type { Block, Chapter, SearchEntry } from '@/lib/wabiopedia/content'
import { articleSchema, breadcrumbSchema, graph, howToSchema, itemListSchema } from '@/lib/schema'

// Общий рендер Вабиопедии для обеих языковых версий (ru: app/wabiopedia,
// kk: app/kk/wabiopedia) — данные (главы/статьи/поисковый индекс) и базовый
// путь передаются снаружи, здесь только вёрстка и разметка schema.org, чтобы
// не дублировать ~250 строк JSX между двумя почти одинаковыми страницами.

const iconMap = { BookOpen, Rocket, MessageCircle, UserCircle, KanbanSquare, Bot, Users, BarChart3, Settings, HelpCircle, MessageSquare, Sparkles, Package, LayoutGrid, CreditCard, ShieldCheck }

const UI = {
  ru: {
    eyebrow: 'Вабиопедия',
    homeLabel: 'Главная',
    overview: 'Обзор Вабиопедии',
    homeTitle: 'База знаний Wabio',
    homeIntro: 'Здесь собрано всё, как устроен Wabio: от первого подключения WhatsApp до тонкостей распределения сделок и автоматизации. Выберите главу слева или воспользуйтесь поиском наверху.',
    back: 'Назад',
    next: 'Далее',
    notFoundCrumb: 'Не найдено',
    notFoundTitle: 'Такой статьи нет',
    notFoundDesc: 'Возможно, ссылка устарела — воспользуйтесь поиском или откройте обзор Вабиопедии.',
    notFoundCta: 'К обзору Вабиопедии',
    articlesWord: (n: number) => {
      const mod10 = n % 10, mod100 = n % 100
      if (mod10 === 1 && mod100 !== 11) return 'статья'
      if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100)) return 'статьи'
      return 'статей'
    },
    inLanguage: 'ru-RU',
    homeUrl: '/',
  },
  kk: {
    eyebrow: 'Вабиопедия',
    homeLabel: 'Басты бет',
    overview: 'Вабиопедия шолуы',
    homeTitle: 'Wabio білім базасы',
    homeIntro: 'Мұнда Wabio қалай құрылғаны туралы бәрі жиналған: алғашқы WhatsApp қосудан бастап, мәмілелерді бөлу мен автоматтандырудың нәзіктіктеріне дейін. Солдан тарауды таңдаңыз немесе жоғарыдағы іздеуді пайдаланыңыз.',
    back: 'Артқа',
    next: 'Келесі',
    notFoundCrumb: 'Табылмады',
    notFoundTitle: 'Мұндай мақала жоқ',
    notFoundDesc: 'Сілтеме ескірген болуы мүмкін — іздеуді пайдаланыңыз немесе Вабиопедия шолуын ашыңыз.',
    notFoundCta: 'Вабиопедия шолуына',
    articlesWord: (_n: number) => 'мақала',
    inLanguage: 'kk-KZ',
    homeUrl: '/kk',
  },
  en: {
    eyebrow: 'Wabiopedia',
    homeLabel: 'Home',
    overview: 'Wabiopedia overview',
    homeTitle: 'Wabio knowledge base',
    homeIntro: 'Everything about how Wabio works: from connecting WhatsApp for the first time to the details of deal routing and automation. Pick a chapter on the left or use the search above. The Wabio interface is in Russian and Kazakh, so menu names are given with the original Russian label.',
    back: 'Back',
    next: 'Next',
    notFoundCrumb: 'Not found',
    notFoundTitle: 'This article does not exist',
    notFoundDesc: 'The link may be outdated — use the search or open the Wabiopedia overview.',
    notFoundCta: 'Go to the Wabiopedia overview',
    articlesWord: (n: number) => (n === 1 ? 'article' : 'articles'),
    inLanguage: 'en',
    homeUrl: '/en',
  },
} as const

type Locale = keyof typeof UI

function ChapterIcon({ name, className }: { name: string; className?: string }) {
  const Icon = iconMap[name as keyof typeof iconMap] ?? BookOpen
  return <Icon className={className} />
}

function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="size-3.5 shrink-0" />}
          {it.href ? <Link href={it.href} className="transition-colors hover:text-primary">{it.label}</Link> : <span className="text-foreground">{it.label}</span>}
        </span>
      ))}
    </div>
  )
}

function Sidebar({ chapters, basePath, activeChapter, activeArticle, overviewLabel }: { chapters: Chapter[]; basePath: string; activeChapter?: string; activeArticle?: string; overviewLabel: string }) {
  return (
    <nav className="flex flex-col gap-1">
      <Link href={basePath} className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${!activeChapter ? 'bg-primary/15 text-primary' : 'hover:bg-muted'}`}>
        {overviewLabel}
      </Link>
      {chapters.map((ch) => {
        const isActiveChapter = ch.slug === activeChapter
        return (
          <div key={ch.slug} className="mt-1">
            <Link
              href={`${basePath}/${ch.slug}`}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${isActiveChapter && !activeArticle ? 'bg-primary/15 text-primary' : 'hover:bg-muted'}`}
            >
              <ChapterIcon name={ch.icon} className="size-4 shrink-0" />
              {ch.title}
            </Link>
            {isActiveChapter && (
              <div className="ml-4 mt-0.5 flex flex-col gap-0.5 border-l border-border pl-4">
                {ch.articles.map((a) => (
                  <Link
                    key={a.slug}
                    href={`${basePath}/${ch.slug}/${a.slug}`}
                    className={`rounded-lg px-2.5 py-1.5 text-sm transition ${a.slug === activeArticle ? 'font-semibold text-primary' : 'text-muted-foreground hover:text-foreground'}`}
                  >
                    {a.title}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </nav>
  )
}

function renderBlock(b: Block, i: number) {
  switch (b[0]) {
    case 'p': return <p key={i} className="leading-7 text-muted-foreground">{b[1]}</p>
    case 'h2': return <h2 key={i} className="mt-10 text-2xl font-semibold text-foreground">{b[1]}</h2>
    case 'h3': return <h3 key={i} className="mt-8 text-lg font-semibold text-foreground">{b[1]}</h3>
    case 'list': return <ul key={i} className="list-disc space-y-2 pl-5 leading-7 text-muted-foreground marker:text-primary">{b[1].map((x, j) => <li key={j}>{x}</li>)}</ul>
    case 'steps': return <ol key={i} className="flex flex-col gap-3">{b[1].map((x, j) => <li key={j} className="flex gap-3"><span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">{j + 1}</span><span className="leading-7 text-muted-foreground">{x}</span></li>)}</ol>
    case 'note': return <div key={i} className="flex gap-3 rounded-2xl border border-primary/25 bg-primary/10 p-4 text-sm leading-6"><Info className="mt-0.5 size-4 shrink-0 text-primary" /><p>{b[1]}</p></div>
    case 'warn': return <div key={i} className="flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6"><Info className="mt-0.5 size-4 shrink-0 text-amber-600" /><p>{b[1]}</p></div>
    case 'img': return <div key={i} className="overflow-hidden rounded-[20px] border border-border shadow-sm"><Image src={`/wabiopedia-img/${b[1]}`} alt={b[2]} width={2000} height={1200} className="w-full" /></div>
    case 'table': return (
      <div key={i} className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead><tr className="border-b border-border bg-muted/60">{b[1].map((h, j) => <th key={j} className="p-4 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{b[2].map((row, ri) => <tr key={ri} className="border-b border-border align-top last:border-0">{row.map((c, ci) => <td key={ci} className="p-4 leading-6 text-muted-foreground first:font-medium first:text-foreground">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    )
  }
}

type ViewProps = { chapters: Chapter[]; searchIndex: SearchEntry[]; basePath: string; locale: Locale }

function Layout({ chapters, searchIndex, basePath, locale, activeChapter, activeArticle, crumbs, schema, children }: ViewProps & { activeChapter?: string; activeArticle?: string; crumbs: { label: string; href?: string }[]; schema?: object; children: React.ReactNode }) {
  const t = UI[locale]
  return (
    <Shell locale={locale} schema={schema}>
      <main className="container py-14 md:py-20">
        <div className="mb-10">
          <p className="mb-3 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[.22em] text-primary md:justify-start"><span className="h-px w-5 bg-primary/50" />{t.eyebrow}</p>
          <WabiopediaSearch index={searchIndex} basePath={basePath} locale={locale} />
        </div>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[240px_1fr]">
          <aside className="lg:sticky lg:top-28 lg:h-fit"><Sidebar chapters={chapters} basePath={basePath} activeChapter={activeChapter} activeArticle={activeArticle} overviewLabel={t.overview} /></aside>
          <div className="min-w-0">
            <Crumbs items={crumbs} />
            {children}
          </div>
        </div>
      </main>
    </Shell>
  )
}

function WabiopediaHome({ chapters, searchIndex, basePath, locale }: ViewProps) {
  const t = UI[locale]
  return (
    <Layout
      chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale}
      crumbs={[{ label: t.homeLabel, href: t.homeUrl }, { label: t.eyebrow }]}
      schema={graph(
        breadcrumbSchema([{ name: t.homeLabel, url: t.homeUrl }, { name: t.eyebrow, url: basePath }]),
        itemListSchema(chapters.map((ch) => ({ name: ch.title, url: `${basePath}/${ch.slug}` }))),
      )}
    >
      <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{t.homeTitle}</h1>
      <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">{t.homeIntro}</p>
      <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
        {chapters.map((ch) => (
          <Link key={ch.slug} href={`${basePath}/${ch.slug}`} className="group flex flex-col rounded-[28px] border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_28px_60px_-28px_var(--primary)]">
            <div className="mb-4 grid size-11 place-items-center rounded-2xl bg-primary/15 text-primary"><ChapterIcon name={ch.icon} className="size-5" /></div>
            <h2 className="font-display text-lg font-semibold transition-colors group-hover:text-primary">{ch.title}</h2>
            <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{ch.desc}</p>
            <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-muted-foreground/70">{ch.articles.length} {t.articlesWord(ch.articles.length)}</p>
          </Link>
        ))}
      </div>
    </Layout>
  )
}

function ChapterPage({ chapters, searchIndex, basePath, locale, slug }: ViewProps & { slug: string }) {
  const t = UI[locale]
  const ch = chapters.find((c) => c.slug === slug)
  if (!ch) return <NotFoundBlock chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale} />
  return (
    <Layout
      chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale}
      activeChapter={slug}
      crumbs={[{ label: t.homeLabel, href: t.homeUrl }, { label: t.eyebrow, href: basePath }, { label: ch.title }]}
      schema={graph(
        breadcrumbSchema([{ name: t.homeLabel, url: t.homeUrl }, { name: t.eyebrow, url: basePath }, { name: ch.title, url: `${basePath}/${ch.slug}` }]),
        itemListSchema(ch.articles.map((a) => ({ name: a.title, url: `${basePath}/${ch.slug}/${a.slug}` }))),
      )}
    >
      <div className="mb-3 grid size-11 place-items-center rounded-2xl bg-primary/15 text-primary"><ChapterIcon name={ch.icon} className="size-5" /></div>
      <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{ch.title}</h1>
      <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">{ch.desc}</p>
      <div className="mt-10 flex flex-col divide-y divide-border rounded-[28px] border border-border bg-card">
        {ch.articles.map((a) => (
          <Link key={a.slug} href={`${basePath}/${ch.slug}/${a.slug}`} className="group flex items-center justify-between gap-4 p-6 transition-colors hover:bg-muted/60">
            <div className="min-w-0">
              <h2 className="font-semibold transition-colors group-hover:text-primary">{a.title}</h2>
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{a.summary}</p>
            </div>
            <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
          </Link>
        ))}
      </div>
    </Layout>
  )
}

function ArticlePage({ chapters, searchIndex, basePath, locale, chapterSlug, articleSlug }: ViewProps & { chapterSlug: string; articleSlug: string }) {
  const t = UI[locale]
  const chapter = chapters.find((c) => c.slug === chapterSlug)
  const article = chapter?.articles.find((a) => a.slug === articleSlug)
  if (!chapter || !article) return <NotFoundBlock chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale} />
  const idx = chapter.articles.findIndex((a) => a.slug === articleSlug)
  const prev = idx > 0 ? chapter.articles[idx - 1] : null
  const next = idx < chapter.articles.length - 1 ? chapter.articles[idx + 1] : null
  const url = `${basePath}/${chapterSlug}/${articleSlug}`
  const stepsBlock = article.blocks.find((b): b is ['steps', string[]] => b[0] === 'steps')
  const articleSchemaObj = stepsBlock
    ? howToSchema({ name: article.title, description: article.summary, url, steps: stepsBlock[1], inLanguage: t.inLanguage })
    : articleSchema({ headline: article.title, description: article.summary, url, datePublished: '2026-09-09', inLanguage: t.inLanguage })
  return (
    <Layout
      chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale}
      activeChapter={chapterSlug} activeArticle={articleSlug}
      crumbs={[{ label: t.homeLabel, href: t.homeUrl }, { label: t.eyebrow, href: basePath }, { label: chapter.title, href: `${basePath}/${chapterSlug}` }, { label: article.title }]}
      schema={graph(
        breadcrumbSchema([{ name: t.homeLabel, url: t.homeUrl }, { name: t.eyebrow, url: basePath }, { name: chapter.title, url: `${basePath}/${chapterSlug}` }, { name: article.title, url }]),
        articleSchemaObj,
      )}
    >
      <article className="max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{article.title}</h1>
        <p className="mt-3 text-lg leading-7 text-muted-foreground">{article.summary}</p>
        <div className="mt-10 flex flex-col gap-5">{article.blocks.map(renderBlock)}</div>
      </article>
      <div className="mt-14 grid max-w-3xl grid-cols-1 gap-3 border-t border-border pt-8 sm:grid-cols-2">
        {prev
          ? <Link href={`${basePath}/${chapterSlug}/${prev.slug}`} className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/30"><ArrowLeft className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-x-1" /><span className="min-w-0"><span className="block text-xs text-muted-foreground">{t.back}</span><span className="block truncate text-sm font-semibold">{prev.title}</span></span></Link>
          : <span />}
        {next
          ? <Link href={`${basePath}/${chapterSlug}/${next.slug}`} className="group flex items-center justify-end gap-3 rounded-2xl border border-border bg-card p-4 text-right transition hover:border-primary/30"><span className="min-w-0"><span className="block text-xs text-muted-foreground">{t.next}</span><span className="block truncate text-sm font-semibold">{next.title}</span></span><ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" /></Link>
          : <span />}
      </div>
    </Layout>
  )
}

function NotFoundBlock({ chapters, searchIndex, basePath, locale }: ViewProps) {
  const t = UI[locale]
  return (
    <Layout chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale} crumbs={[{ label: t.eyebrow, href: basePath }, { label: t.notFoundCrumb }]}>
      <div className="rounded-[28px] border border-border bg-card p-10 text-center">
        <p className="font-display text-5xl font-semibold text-primary">404</p>
        <h1 className="mt-4 text-2xl font-semibold">{t.notFoundTitle}</h1>
        <p className="mt-2 text-muted-foreground">{t.notFoundDesc}</p>
        <div className="mt-6 flex justify-center"><Button href={basePath}>{t.notFoundCta}</Button></div>
      </div>
    </Layout>
  )
}

export function WabiopediaView({ chapters, searchIndex, basePath, locale, slug }: ViewProps & { slug: string[] }) {
  if (slug.length === 0) return <WabiopediaHome chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale} />
  if (slug.length === 1) return <ChapterPage chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale} slug={slug[0]} />
  if (slug.length === 2) return <ArticlePage chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale} chapterSlug={slug[0]} articleSlug={slug[1]} />
  return <NotFoundBlock chapters={chapters} searchIndex={searchIndex} basePath={basePath} locale={locale} />
}
