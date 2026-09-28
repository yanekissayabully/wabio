import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { colorForIndex } from '@/lib/tags'
import { CACHE_SHORT_HEADERS } from '@/lib/cache'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: каталог тегов компании — общий на всех, не личный (в отличие от папок чатов)
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const tags = await db.tag.findMany({ where: { companyId: dbUser.companyId }, orderBy: { createdAt: 'asc' } })
  return Response.json({ tags }, { headers: CACHE_SHORT_HEADERS })
}

// POST: создать новый тег (без ограничения на количество в каталоге —
// ограничен только список тегов НА ОДНОЙ сделке/контакте, см. lib/tags.ts)
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  if (!name) return Response.json({ error: 'invalid_name' }, { status: 400 })
  if (name.length > 40) return Response.json({ error: 'name_too_long', message: 'Название тега не длиннее 40 символов' }, { status: 400 })

  const existing = await db.tag.findFirst({ where: { companyId: dbUser.companyId, name: { equals: name, mode: 'insensitive' } } })
  if (existing) return Response.json({ ok: true, tag: existing })

  const count = await db.tag.count({ where: { companyId: dbUser.companyId } })
  const tag = await db.tag.create({ data: { companyId: dbUser.companyId, name, color: colorForIndex(count) } })
  return Response.json({ ok: true, tag })
}
