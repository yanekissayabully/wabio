import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { CHAT_PAGE, chatPage, chatRows } from '@/lib/chat-list'

export const runtime = 'nodejs'

// GET ?offset=N — следующая порция чатов (по времени последнего сообщения) для кнопки «Загрузить ещё».
// GET ?ids=a,b,c[&selected=id] — свежие строки конкретных чатов (обновить те, где пришли новые сообщения); у открытого
// чата (selected) — сразу с последней страницей переписки.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const url = new URL(req.url)
  const fallback = (await db.whatsAppAccount.findFirst({ where: { companyId: user.companyId }, orderBy: { createdAt: 'asc' }, select: { id: true } }))?.id
  const idsParam = url.searchParams.get('ids')
  if (idsParam) {
    const ids = [...new Set(idsParam.split(',').filter(Boolean))].slice(0, 100)
    const selectedId = url.searchParams.get('selected')
    return Response.json({ rows: await chatRows(user, ids, { fallbackWhatsappAccountId: fallback, selectedId }) })
  }
  const offset = Math.max(0, Math.round(Number(url.searchParams.get('offset')) || 0))
  const page = await chatPage(user, offset, CHAT_PAGE)
  return Response.json({ rows: await chatRows(user, page.ids, { fallbackWhatsappAccountId: fallback }), hasMore: page.hasMore, nextOffset: page.nextOffset })
}
