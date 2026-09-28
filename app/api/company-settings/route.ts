import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: общие настройки компании, которые не привязаны к отдельной модели
// (сейчас — только правило автосоздания сделок на входящее сообщение).
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const company = await db.company.findUnique({ where: { id: dbUser.companyId }, select: { dealAutoCreateMode: true } })
  return Response.json({ settings: company })
}

// PATCH: обновить — только OWNER/ADMIN
export async function PATCH(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden', message: 'Настраивать это могут только владелец или администратор' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}
  if (['ALWAYS', 'ONLY_IF_NO_OPEN', 'NEVER_IF_ANY'].includes(body?.dealAutoCreateMode)) {
    data.dealAutoCreateMode = body.dealAutoCreateMode
  }
  if (Object.keys(data).length === 0) return Response.json({ error: 'invalid_body' }, { status: 400 })

  const company = await db.company.update({ where: { id: dbUser.companyId }, data, select: { dealAutoCreateMode: true } })
  return Response.json({ ok: true, settings: company })
}
