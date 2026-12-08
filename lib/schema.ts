import { PRESETS, basketPrice } from '@/lib/billing-catalog'
import { PRESET_TEXT } from '@/lib/pricing-text'
// JSON-LD структурированные данные (schema.org) — отдельная фабрика чистых
// объектов, без JSX (рендерит их components/json-ld.tsx). Собираем всё под
// одним <script> на страницу через graph() — Google одинаково хорошо читает
// как несколько отдельных <script type="application/ld+json">, так и один
// с массивом @graph, а один тег на страницу проще держать в разметке.
const SITE_URL = 'https://wabio.kz'
const LOGO_URL = `${SITE_URL}/wabio-logo-badge.png`

export function graph(...schemas: (object | null | false)[]) {
  return { '@context': 'https://schema.org', '@graph': schemas.filter(Boolean) }
}

function abs(path: string) {
  return path.startsWith('http') ? path : `${SITE_URL}${path}`
}

// Организация — рендерится один раз в app/layout.tsx, действует на весь
// сайт. Телефон с сайта (+7 777 000-00-00, см. Contact() в
// app/[[...slug]]/page.tsx) — очевидный плейсхолдер, не настоящий номер,
// поэтому в машиночитаемые данные его не кладём (Google может вытащить его
// в Knowledge Panel как реальный контакт — вводить в заблуждение не стоит),
// хотя текстом на странице он и показан.
export function organizationSchema() {
  return {
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: 'Wabio',
    url: SITE_URL,
    logo: { '@type': 'ImageObject', url: LOGO_URL, width: 256, height: 256 },
    description: 'Официальный WhatsApp Business API для команд, которые растут: общий чат, CRM, автоматизация и аналитика в одном рабочем пространстве.',
    email: 'crmbolat@outlook.com',
    address: { '@type': 'PostalAddress', addressLocality: 'Алматы', addressCountry: 'KZ' },
  }
}

export function websiteSchema() {
  return {
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: 'Wabio',
    url: SITE_URL,
    publisher: { '@id': `${SITE_URL}/#organization` },
    inLanguage: ['ru-RU', 'kk-KZ'],
    // Вабиопедия — единственный реально работающий поиск на сайте
    // (components/wabiopedia-search.tsx), но он клиентский, без URL с
    // query-параметром, поэтому Google не сможет исполнить этот SearchAction
    // сам — оставляем как декларацию структуры сайта, не как рабочую фичу
    // для сниппета "поиск сайта" в выдаче.
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/wabiopedia?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  }
}

export function breadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.url) })),
  }
}

export function faqSchema(items: { question: string; answer: string }[]) {
  return {
    '@type': 'FAQPage',
    mainEntity: items.map((it) => ({ '@type': 'Question', name: it.question, acceptedAnswer: { '@type': 'Answer', text: it.answer } })),
  }
}

export function itemListSchema(items: { name: string; url: string }[]) {
  return {
    '@type': 'ItemList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, url: abs(it.url) })),
  }
}

export function articleSchema({
  headline, description, url, datePublished, dateModified, inLanguage = 'ru-RU',
}: { headline: string; description: string; url: string; datePublished: string; dateModified?: string; inLanguage?: string }) {
  return {
    '@type': 'Article',
    headline,
    description,
    url: abs(url),
    inLanguage,
    datePublished,
    dateModified: dateModified ?? datePublished,
    image: LOGO_URL,
    author: { '@id': `${SITE_URL}/#organization` },
    publisher: { '@id': `${SITE_URL}/#organization` },
    mainEntityOfPage: { '@type': 'WebPage', '@id': abs(url) },
  }
}

// Для статей Вабиопедии со шагами (блок 'steps') HowTo — более точное
// семантическое соответствие контенту, чем обычный Article: Google может
// показать пошаговый rich snippet прямо в выдаче.
export function howToSchema({
  name, description, url, steps, inLanguage = 'ru-RU',
}: { name: string; description: string; url: string; steps: string[]; inLanguage?: string }) {
  return {
    '@type': 'HowTo',
    name,
    description,
    url: abs(url),
    inLanguage,
    step: steps.map((text, i) => ({ '@type': 'HowToStep', position: i + 1, text })),
  }
}

export function techArticleSchema(args: { headline: string; description: string; url: string; inLanguage?: string }) {
  return { ...articleSchema({ ...args, datePublished: '2026-09-09' }), '@type': 'TechArticle' }
}

// Готовые наборы из калькулятора — цены считаются из каталога, как в продукте.
const pricingTiers = (locale: 'ru' | 'kk' | 'en') => PRESETS.map((p) => ({ name: PRESET_TEXT[p.key][locale][0], price: basketPrice(p.seats, p.addons), description: PRESET_TEXT[p.key][locale][1] }))

export function pricingSchema(locale: 'ru' | 'kk' | 'en' = 'ru') {
  return {
    '@type': 'SoftwareApplication',
    name: 'Wabio',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: SITE_URL,
    description: {
      kk: 'Команданың WhatsApp арқылы клиенттермен байланысуына арналған SaaS-платформа: ортақ inbox, CRM, автоматтандыру және аналитика.',
      ru: 'SaaS-платформа для общения команды с клиентами в WhatsApp: общий inbox, CRM, автоматизация и аналитика.',
      en: 'A SaaS platform for teams talking to customers on WhatsApp: shared inbox, CRM, automation and analytics.',
    }[locale],
    offers: pricingTiers(locale).map((tier) => ({
      '@type': 'Offer',
      name: tier.name,
      price: tier.price,
      priceCurrency: 'KZT',
      description: tier.description,
      url: `${SITE_URL}${locale === 'ru' ? '' : `/${locale}`}/pricing`,
    })),
    // aggregateRating сюда намеренно не добавляем — реальных отзывов/рейтинга
    // пока нет, а Google карает за выдуманные рейтинги в структурированных
    // данных (нарушение Rich Results policy).
  }
}
