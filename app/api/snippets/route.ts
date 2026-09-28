import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { CACHE_SHORT_HEADERS } from '@/lib/cache'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: заготовки компании — общий каталог на всю команду, не личный
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const snippets = await db.snippet.findMany({ where: { companyId: dbUser.companyId }, orderBy: { title: 'asc' } })
  return Response.json({ snippets }, { headers: CACHE_SHORT_HEADERS })
}

// POST: создать заготовку — обычный текст, без модерации Meta (в отличие
// от WABA-шаблонов), работает как любое обычное сообщение
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const title = String(body?.title ?? '').trim()
  const text = String(body?.body ?? '').trim()
  if (!title || !text) return Response.json({ error: 'missing_fields', message: 'Нужны title и body' }, { status: 400 })

  const snippet = await db.snippet.create({ data: { companyId: dbUser.companyId, title, body: text } })
  return Response.json({ ok: true, snippet })
}
