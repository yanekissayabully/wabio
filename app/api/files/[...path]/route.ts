import { NextRequest } from 'next/server'
import { get } from '@vercel/blob'
import { PUBLIC_PREFIXES } from '@/lib/public-files'

export const runtime = 'nodejs'

// Публичная отдача файлов из приватного хранилища — только из разрешённых папок (lib/public-files.ts):
// фото товаров (их забирает Meta для каталога WhatsApp) и вложения для Instagram. Имя файла со случайным суффиксом,
// поэтому файл неизменен — кешируем надолго.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const pathname = path.map((p) => decodeURIComponent(p)).join('/')
  if (pathname.includes('..') || !PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) return new Response('Not found', { status: 404 })
  const file = await get(pathname, { access: 'private' }).catch(() => null)
  if (!file || file.statusCode !== 200 || !file.stream) return new Response('Not found', { status: 404 })
  return new Response(file.stream, {
    headers: {
      'Content-Type': file.blob.contentType || 'application/octet-stream',
      'Content-Length': String(file.blob.size),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
