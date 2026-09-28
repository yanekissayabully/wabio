import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

const PLANS = ['TRIAL', 'START', 'BUSINESS', 'PRO', 'ENTERPRISE']

// PATCH: сменить тариф компании — только администратор платформы
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const admin = await db.platformUser.findUnique({ where: { email: session.user.email } })
  if (!admin) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const plan = String(body?.plan ?? '')
  if (!PLANS.includes(plan)) return Response.json({ error: 'invalid_plan' }, { status: 400 })

  const company = await db.company.update({ where: { id }, data: { plan: plan as any, planUpdatedAt: new Date() } })
  return Response.json({ ok: true, company })
}
