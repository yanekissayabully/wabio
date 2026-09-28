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
  chapters, slug, basePath, altBasePath, altLang, brandSuffix, defaultTitle, defaultDescription,
}: {
  chapters: Chapter[]
  slug: string[]
  basePath: string // '/wabiopedia' | '/kk/wabiopedia'
  altBasePath: string // путь той же статьи на другом языке — та же структура slug'ов, см. lib/wabiopedia/content.kk.ts
  altLang: 'ru' | 'kk'
  brandSuffix: string // ' — Вабиопедия — Wabio'
  defaultTitle: string
  defaultDescription: string
}): Metadata {
  const path = basePath + (slug.length ? '/' + slug.join('/') : '')
  const altPath = altBasePath + (slug.length ? '/' + slug.join('/') : '')
  const alternates = { canonical: path, languages: { [altLang]: altPath } }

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
