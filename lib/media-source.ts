import { get } from '@vercel/blob'
import { db } from '@/lib/db'
import { decryptToken } from '@/lib/token-crypto'
import { fileUrl, getFilePath } from '@/lib/telegram'

const GRAPH_VERSION = 'v21.0'

type MediaMessage = {
  mediaId: string | null
  mediaUrl: string | null
  mediaMimeType: string | null
  mediaFilename: string | null
  telegramAccountId: string | null
  whatsappAccountId: string | null
  mediaStoredPath?: string | null
}

export type MediaSource = { ok: true; res: Response; mime: string; filename: string | null } | { ok: false; status: number; error: string }

// Открывает файл сообщения и возвращает ответ с потоком байтов. Сначала наша копия в Vercel Blob (её делает
// lib/media-archive.ts), иначе — источник (Instagram CDN, Telegram, Meta WhatsApp): ссылки у Meta временные и требуют
// токен, поэтому за байтами ходим сами. Используется прокси /api/media/[messageId], расшифровкой голосовых (lib/ai.ts)
// и самим архивом (с stored: false — чтобы скачать именно у источника).
export async function openMessageMedia(message: MediaMessage, opts: { stored?: boolean } = {}): Promise<MediaSource> {
  if (message.mediaStoredPath && opts.stored !== false) {
    const file = await get(message.mediaStoredPath, { access: 'private' }).catch(() => null)
    if (file && file.statusCode === 200 && file.stream) {
      const res = new Response(file.stream, { headers: { 'content-length': String(file.blob.size) } })
      return { ok: true, res, mime: message.mediaMimeType || file.blob.contentType || 'application/octet-stream', filename: message.mediaFilename }
    }
  }
  return openFromSource(message)
}

async function openFromSource(message: MediaMessage): Promise<MediaSource> {
  if (!message.mediaId && !message.mediaUrl) return { ok: false, status: 404, error: 'not_found' }

  // Instagram: прямая временная ссылка CDN, токен не нужен.
  if (message.mediaUrl) {
    const res = await fetch(message.mediaUrl)
    if (!res.ok || !res.body) return { ok: false, status: 502, error: 'media_fetch_failed' }
    return { ok: true, res, mime: message.mediaMimeType || res.headers.get('content-type') || 'application/octet-stream', filename: message.mediaFilename }
  }

  // Telegram: mediaId — это file_id; узнаём путь файла у Telegram.
  if (message.telegramAccountId && message.mediaId) {
    const tg = await db.telegramAccount.findUnique({ where: { id: message.telegramAccountId } })
    if (!tg) return { ok: false, status: 404, error: 'not_found' }
    const f = await getFilePath(tg.accessToken, message.mediaId)
    if (!f.ok) return { ok: false, status: 502, error: 'media_lookup_failed' }
    const res = await fetch(fileUrl(tg.accessToken, f.path))
    if (!res.ok || !res.body) return { ok: false, status: 502, error: 'media_fetch_failed' }
    return { ok: true, res, mime: message.mediaMimeType || res.headers.get('content-type') || 'application/octet-stream', filename: message.mediaFilename }
  }

  // WhatsApp: по media_id получаем временную ссылку и скачиваем с тем же токеном.
  const account = message.whatsappAccountId ? await db.whatsAppAccount.findUnique({ where: { id: message.whatsappAccountId } }) : null
  if (!account) return { ok: false, status: 404, error: 'not_found' }
  const token = account.accessToken ? decryptToken(account.accessToken) : null
  if (!token) return { ok: false, status: 500, error: 'no_access_token' }
  const metaRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${message.mediaId}`, { headers: { Authorization: `Bearer ${token}` } })
  if (!metaRes.ok) return { ok: false, status: 502, error: 'media_lookup_failed' }
  const { url } = await metaRes.json()
  if (!url) return { ok: false, status: 502, error: 'no_url' }
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok || !res.body) return { ok: false, status: 502, error: 'media_fetch_failed' }
  return { ok: true, res, mime: message.mediaMimeType || res.headers.get('content-type') || 'application/octet-stream', filename: message.mediaFilename }
}
