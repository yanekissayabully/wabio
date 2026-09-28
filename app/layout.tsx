import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Unbounded, Manrope } from 'next/font/google'
import { LocaleProvider } from '@/lib/i18n/context'
import { JsonLd } from '@/components/json-ld'
import { graph, organizationSchema, websiteSchema } from '@/lib/schema'
import './globals.css'

const display = Unbounded({ subsets: ['latin', 'cyrillic'], weight: ['500', '600', '700'], variable: '--font-display' })
const body = Manrope({ subsets: ['latin', 'cyrillic'], weight: ['400', '500', '600', '700', '800'], variable: '--font-body' })

// SEO-база сайта: metadataBase — чтобы относительные og:image (см.
// app/opengraph-image.tsx) резолвились в абсолютные URL без ручного
// прописывания домена в каждой странице; title.template — единый суффикс
// "— Wabio" для всех страниц, которые задают свой title через
// generateMetadata (маркетинговый catch-all, Вабиопедия); default — то, что
// покажется, если страница вообще не переопределит title (CRM-роуты вроде
// /login — они не индексируются, см. app/robots.ts, но title всё равно
// должен быть осмысленным во вкладке браузера).
export const metadata: Metadata = {
  metadataBase: new URL('https://wabio.kz'),
  title: { default: 'Wabio — WhatsApp для бизнеса', template: '%s — Wabio' },
  description: 'Официальный WhatsApp Business API для команд, которые растут: общий чат, CRM, автоматизация и аналитика в одном рабочем пространстве.',
  openGraph: {
    siteName: 'Wabio',
    type: 'website',
    locale: 'ru_RU',
  },
  twitter: {
    card: 'summary_large_image',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f8f7f3',
  // viewportFit — под вырез/Dynamic Island (используем safe-area-inset-* в
  // полноэкранном чате на телефоне). interactiveWidget: resizes-content —
  // просим браузер реально уменьшать viewport под открытую клавиатуру
  // (а не просто наезжать поверх контента) — без этого поле ввода в
  // полноэкранном чате могло бы уезжать за экран на части Android-браузеров.
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
}

// Organization + WebSite — на весь сайт разом, одна пара тегов в <head>
// каждой страницы (в т.ч. CRM — безвредно, туда Google всё равно не дойдёт,
// см. app/robots.ts, но упрощает — не нужно решать для каждого layout'а
// отдельно). Схемы конкретных страниц (хлебные крошки, FAQ, статьи,
// тарифы) — рядом со своим контентом, см. app/[[...slug]]/page.tsx,
// app/kk/[[...slug]]/page.tsx и app/wabiopedia/[[...slug]]/page.tsx.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru" className={`${display.variable} ${body.variable} bg-background`}><body className="antialiased"><JsonLd data={graph(organizationSchema(), websiteSchema())} /><LocaleProvider>{children}</LocaleProvider><div className="grain-overlay" />{process.env.NODE_ENV === 'production' && <Analytics />}</body></html>
}
