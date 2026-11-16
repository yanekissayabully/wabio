import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { gateAddon } from '@/lib/billing'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: правило распределения компании (создаётся с дефолтами при первом обращении)
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const rule = await db.distributionRule.upsert({
    where: { companyId: dbUser.companyId },
    update: {},
    create: { companyId: dbUser.companyId },
  })
  return Response.json({ rule })
}

// PATCH: обновить правило — только OWNER/ADMIN
export async function PATCH(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden', message: 'Настраивать распределение могут только владелец или администратор' }, { status: 403 })
  }
  const addonBlocked = await gateAddon(dbUser.companyId, 'distribution')
  if (addonBlocked) return addonBlocked

  const body = await req.json().catch(() => null)
  const fields = ['enabled', 'useSchedule', 'useWorkload', 'useEfficiency', 'workloadWeight', 'efficiencyWeight'] as const
  const data: Record<string, unknown> = {}
  for (const key of fields) if (key in (body ?? {})) data[key] = body[key]

  const rule = await db.distributionRule.upsert({
    where: { companyId: dbUser.companyId },
    update: data,
    create: { companyId: dbUser.companyId, ...data },
  })
  return Response.json({ ok: true, rule })
}
