import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: сотрудники компании с их весовыми квотами (метод PERCENTAGE)
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const members = await db.user.findMany({
    where: { companyId: dbUser.companyId },
    select: { id: true, name: true, email: true, distributionWeight: true },
    orderBy: { createdAt: 'asc' },
  })
  return Response.json({ members })
}

// PATCH: изменить квоту одного сотрудника — только OWNER/ADMIN
export async function PATCH(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const userId = String(body?.userId ?? '')
  const weight = Number(body?.weight ?? 0)
  if (!userId || Number.isNaN(weight) || weight < 0 || weight > 100) {
    return Response.json({ error: 'invalid_input' }, { status: 400 })
  }

  const target = await db.user.findUnique({ where: { id: userId } })
  if (!target || target.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.user.update({ where: { id: userId }, data: { distributionWeight: weight } })
  return Response.json({ ok: true })
}
