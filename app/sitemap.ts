import type { MetadataRoute } from 'next'
import { MARKETING_SLUGS, slugToPath } from '@/lib/site-routes'
import { chapters } from '@/lib/wabiopedia/content'
import { chaptersKk } from '@/lib/wabiopedia/content.kk'
import { chaptersEn } from '@/lib/wabiopedia/content.en'
import type { Chapter } from '@/lib/wabiopedia/content'

const BASE = 'https://wabio.kz'

function wabiopediaUrls(chs: Chapter[], basePath: string, now: Date, homePriority: number): MetadataRoute.Sitemap {
  return [
    { url: `${BASE}${basePath}`, lastModified: now, changeFrequency: 'weekly', priority: homePriority },
    ...chs.map((ch) => ({ url: `${BASE}${basePath}/${ch.slug}`, lastModified: now, changeFrequency: 'monthly' as const, priority: homePriority - 0.1 })),
    ...chs.flatMap((ch) => ch.articles.map((a) => ({ url: `${BASE}${basePath}/${ch.slug}/${a.slug}`, lastModified: now, changeFrequency: 'monthly' as const, priority: homePriority - 0.1 }))),
  ]
}

// Собираем sitemap из тех же источников данных, что используют
// generateStaticParams маркетингового сайта (ru/kk) и Вабиопедии (ru/kk) —
// один список путей на каждое дерево, риска разъехаться нет.
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()

  const marketingRu: MetadataRoute.Sitemap = MARKETING_SLUGS.map((slug) => {
    const path = slugToPath(slug)
    return {
      url: `${BASE}${path}`,
      lastModified: now,
      changeFrequency: path === '/' ? 'weekly' : 'monthly',
      priority: path === '/' ? 1 : slug[0] === 'blog' && slug.length > 1 ? 0.5 : 0.8,
    }
  })

  // Казахская версия — те же пути под /kk, кроме корня (там /kk сам и есть
  // "корень" казахской версии, а не /kk + пустой путь дважды).
  const marketingKk: MetadataRoute.Sitemap = MARKETING_SLUGS.map((slug) => {
    const path = slugToPath(slug)
    return {
      url: `${BASE}/kk${path === '/' ? '' : path}`,
      lastModified: now,
      changeFrequency: path === '/' ? 'weekly' : 'monthly',
      priority: path === '/' ? 0.9 : slug[0] === 'blog' && slug.length > 1 ? 0.45 : 0.7,
    }
  })

  // Английская версия — те же пути под /en.
  const marketingEn: MetadataRoute.Sitemap = MARKETING_SLUGS.map((slug) => {
    const path = slugToPath(slug)
    return {
      url: `${BASE}/en${path === '/' ? '' : path}`,
      lastModified: now,
      changeFrequency: path === '/' ? 'weekly' : 'monthly',
      priority: path === '/' ? 0.8 : slug[0] === 'blog' && slug.length > 1 ? 0.4 : 0.6,
    }
  })

  const wabiopediaRu = wabiopediaUrls(chapters, '/wabiopedia', now, 0.7)
  const wabiopediaKk = wabiopediaUrls(chaptersKk, '/kk/wabiopedia', now, 0.65)
  const wabiopediaEn = wabiopediaUrls(chaptersEn, '/en/wabiopedia', now, 0.6)

  return [...marketingRu, ...marketingKk, ...marketingEn, ...wabiopediaRu, ...wabiopediaKk, ...wabiopediaEn]
}
