import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { openMessageMedia } from '@/lib/media-source'

export const runtime = 'nodejs'

// GET: отдаёт файл сообщения — нашу копию из хранилища (lib/media-archive.ts) или, пока её нет, у источника (lib/media-source.ts).
// Вход: cookie (сайт) или Bearer-токен (мобильное приложение) — см. requireAnyUser.
export async function GET(req: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await params
  const dbUser = await requireAnyUser(req)
  if (!dbUser) return new Response('unauthorized', { status: 401 })

  const message = await db.message.findUnique({ where: { id: messageId } })
  if (!message || message.companyId !== dbUser.companyId) return new Response('not_found', { status: 404 })

  const media = await openMessageMedia(message)
  // Источник файл не отдал, а копии нет — обычно это вложение WhatsApp старше ~30 дней, пришедшее до запуска архива.
  // Запоминаем отказ в браузере на сутки, чтобы каждое открытие чата не гоняло сервер и Meta за заведомо пропавшими файлами.
  if (!media.ok) return new Response(media.error, { status: media.status, headers: media.status === 502 ? { 'Cache-Control': 'private, max-age=86400' } : {} })
  return new Response(media.res.body, {
    headers: {
      'Content-Type': media.mime,
      // Файл сообщения никогда не меняется — браузер хранит его у себя, и повторный просмотр чата не гоняет картинки
      // и голосовые заново через сервер (раньше кеш жил 5 минут). private: только в браузере пользователя, не на CDN.
      'Cache-Control': 'private, max-age=31536000, immutable',
      ...(media.filename ? { 'Content-Disposition': `inline; filename="${encodeURIComponent(media.filename)}"` } : {}),
    },
  })
}
