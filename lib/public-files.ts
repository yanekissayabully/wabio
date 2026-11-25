import { put, del } from '@vercel/blob'

// Хранилище Vercel Blob у нас в режиме «private» — публичные файлы туда класть нельзя. Файлы, которые должны быть
// доступны снаружи (фото товаров для каталога WhatsApp и счетов, вложения для Instagram), кладём приватно со
// случайным суффиксом в имени и отдаём через наш маршрут /api/files/<путь> (app/api/files/[...path]/route.ts).
// Отдаются только файлы из разрешённых папок — остальное в хранилище (результаты задач и т.п.) наружу не попадает.

export const PUBLIC_PREFIXES = ['products/', 'outgoing/'] as const
const SITE = () => process.env.SITE_URL || 'https://wabio.kz'
const ROUTE = '/api/files/'

export function publicFileUrl(pathname: string) {
  return `${SITE()}${ROUTE}${pathname.split('/').map(encodeURIComponent).join('/')}`
}

export async function putPublicFile(pathname: string, body: Blob, contentType: string) {
  if (!PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) throw new Error('путь вне публичных папок')
  const uploaded = await put(pathname, body, { access: 'private', addRandomSuffix: true, contentType })
  return { url: publicFileUrl(uploaded.pathname), pathname: uploaded.pathname }
}

// Удалить по нашей публичной ссылке (или по прямой ссылке хранилища — для старых файлов).
export async function deletePublicFile(url: string) {
  const marker = url.indexOf(ROUTE)
  const target = marker >= 0 ? decodeURIComponent(url.slice(marker + ROUTE.length)) : url
  await del(target)
}
