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

// GET: группы доп. полей сделки — сворачиваемые блоки в карточке (как в amoCRM)
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const groups = await db.dealFieldGroup.findMany({ where: { companyId: dbUser.companyId }, orderBy: { order: 'asc' } })
  return Response.json({ groups }, { headers: CACHE_SHORT_HEADERS })
}

// POST: создать группу
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  if (!name) return Response.json({ error: 'invalid_name' }, { status: 400 })

  const count = await db.dealFieldGroup.count({ where: { companyId: dbUser.companyId } })
  const group = await db.dealFieldGroup.create({ data: { companyId: dbUser.companyId, name, order: count } })
  return Response.json({ ok: true, group })
}
