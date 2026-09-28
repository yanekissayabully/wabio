import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: график всех сотрудников компании — только владелец/админ (раньше
// каждый видел хотя бы свой, теперь настройка полностью централизована).
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const schedule = await db.workSchedule.findMany({
    where: { user: { companyId: dbUser.companyId } },
    orderBy: [{ userId: 'asc' }, { dayOfWeek: 'asc' }],
  })
  return Response.json({ schedule })
}

// PUT: заменить весь график конкретного сотрудника целиком — проще, чем
// точечные patch/delete по интервалам. body: { userId, slots: [{dayOfWeek, startMinute, endMinute}] }
export async function PUT(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const userId = String(body?.userId ?? '')
  const slots: { dayOfWeek: number; startMinute: number; endMinute: number }[] = Array.isArray(body?.slots) ? body.slots : []

  // Централизованная настройка — редактировать может только владелец/админ,
  // и за любого сотрудника (не только себя).
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }
  const target = await db.user.findUnique({ where: { id: userId } })
  if (!target || target.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.$transaction([
    db.workSchedule.deleteMany({ where: { userId } }),
    db.workSchedule.createMany({ data: slots.map((s) => ({ userId, ...s })) }),
  ])
  return Response.json({ ok: true })
}
