// Единый список путей маркетингового сайта — раньше жил захардкоженным в
// generateStaticParams двух почти одинаковых файлов (app/[[...slug]] и
// app/kk/[[...slug]]) и рисковал разъехаться при следующей правке одного из
// них. Теперь оба каталога и app/sitemap.ts читают отсюда.
export const BLOG_ARTICLES_COUNT = 6

export const MARKETING_SLUGS: string[][] = [
  [],
  ['features'], ['pricing'], ['integrations'],
  ['partners'], ['contact'], ['docs'],
  ['terms'], ['privacy'], ['data-deletion'],
  ['about'], ['blog'],
  ...Array.from({ length: BLOG_ARTICLES_COUNT }, (_, i) => [`blog`, `article-${i + 1}`]),
]

export function slugToPath(slug: string[]): string {
  return '/' + slug.join('/')
}
