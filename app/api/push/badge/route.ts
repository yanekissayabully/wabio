import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { countAwaitingReply } from '@/lib/awaiting-reply'

export const runtime = 'nodejs'

// GET: число чатов, ждущих ответа — приложение ставит его значком на иконку.
// Вызывается со страницы сайта внутри WebView (cookie сессии).
export async function GET(req: NextRequest) {
  const dbUser = await requireAnyUser(req)
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  return Response.json({ count: await countAwaitingReply(dbUser) })
}
