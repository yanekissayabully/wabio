import type { Metadata } from 'next'
import type { Chapter } from './content'

// Общая логика для generateStaticParams/generateMetadata обеих версий
// Вабиопедии (ru — app/wabiopedia, kk — app/kk/wabiopedia) — раньше жила бы
// продублированной в двух файлах почти дословно (та же ловушка, что уже
// решали для маркетингового сайта через lib/site-routes.ts).
export function wabiopediaStaticParams(chapters: Chapter[]) {
  return [
    { slug: [] },
    ...chapters.map((ch) => ({ slug: [ch.slug] })),
    ...chapters.flatMap((ch) => ch.articles.map((a) => ({ slug: [ch.slug, a.slug] }))),
  ]
}

export function wabiopediaMetadata({
  chapters, slug, basePath, brandSuffix, defaultTitle, defaultDescription,
}: {
  chapters: Chapter[]
  slug: string[]
  basePath: string // '/wabiopedia' | '/kk/wabiopedia' | '/en/wabiopedia'
  brandSuffix: string // ' — Вабиопедия — Wabio'
  defaultTitle: string
  defaultDescription: string
}): Metadata {
  // Все языки — одна структура slug'ов (content.ts, content.kk.ts, content.en.ts), поэтому зеркальный путь известен.
  const tail = slug.length ? '/' + slug.join('/') : ''
  const path = basePath + tail
  const alternates = { canonical: path, languages: { ru: `/wabiopedia${tail}`, kk: `/kk/wabiopedia${tail}`, en: `/en/wabiopedia${tail}` } }

  if (slug.length === 2) {
    const ch = chapters.find((c) => c.slug === slug[0])
    const article = ch?.articles.find((a) => a.slug === slug[1])
    if (article) return { title: { absolute: `${article.title}${brandSuffix}` }, description: article.summary, alternates }
  }
  if (slug.length === 1) {
    const ch = chapters.find((c) => c.slug === slug[0])
    if (ch) return { title: { absolute: `${ch.title}${brandSuffix}` }, description: ch.desc, alternates }
  }
  return { title: { absolute: defaultTitle }, description: defaultDescription, alternates }
}
