import type { MetadataRoute } from 'next'

// Публичный маркетинговый сайт и Вабиопедия — индексировать. Сама CRM
// (/inbox, /admin, служебные /api и формы входа) — не публичный контент,
// поисковику там нечего каталогизировать, и часть роутов требует сессии
// (краулер всё равно упрётся в редирект на /login), так что закрываем явно.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/inbox', '/admin', '/api/', '/login', '/signup', '/forgot-password', '/verify-email', '/team/'],
    },
    sitemap: 'https://wabio.kz/sitemap.xml',
  }
}
