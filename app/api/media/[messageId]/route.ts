import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { decryptToken } from '@/lib/token-crypto'

export const runtime = 'nodejs'

const GRAPH_VERSION = 'v21.0'

// GET: отдаёт файл сообщения, проксируя его из Meta на лету — своей копии
// не храним. Ссылки на скачивание у Meta временные и требуют тот же access
// token в заголовке, поэтому просто редиректнуть браузер нельзя, приходится
// самим сходить за байтами и переслать их дальше.
// Вход: cookie (сайт) или Bearer-токен (мобильное приложение) — см. requireAnyUser.
export async function GET(req: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await params
  const dbUser = await requireAnyUser(req)
  if (!dbUser) return new Response('unauthorized', { status: 401 })

  const message = await db.message.findUnique({ where: { id: messageId }, include: { whatsappAccount: true } })
  if (!message || message.companyId !== dbUser.companyId || !message.mediaId) {
    return new Response('not_found', { status: 404 })
  }
  const token = message.whatsappAccount.accessToken ? decryptToken(message.whatsappAccount.accessToken) : null
  if (!token) return new Response('no_access_token', { status: 500 })

  const metaRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${message.mediaId}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!metaRes.ok) return new Response('media_lookup_failed', { status: 502 })
  const { url } = await metaRes.json()
  if (!url) return new Response('no_url', { status: 502 })

  const fileRes = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (!fileRes.ok || !fileRes.body) return new Response('media_fetch_failed', { status: 502 })

  return new Response(fileRes.body, {
    headers: {
      'Content-Type': message.mediaMimeType || fileRes.headers.get('content-type') || 'application/octet-stream',
      'Cache-Control': 'private, max-age=300',
      ...(message.mediaFilename ? { 'Content-Disposition': `inline; filename="${message.mediaFilename}"` } : {}),
    },
  })
}
