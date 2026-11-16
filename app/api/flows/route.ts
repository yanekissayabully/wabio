import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { gateAddon } from '@/lib/billing'
import { auth } from '@/lib/auth/server'
import type { AutomationTriggerType } from '@prisma/client'
import { validateFlowNodes } from '@/lib/flow-validation'

export const runtime = 'nodejs'

const TRIGGER_TYPES: AutomationTriggerType[] = ['KEYWORD', 'NEW_CONTACT', 'NO_REPLY_TIMEOUT', 'OUTSIDE_HOURS']

async function requireAdmin() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser || (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN')) return null
  return dbUser
}

// GET: список визуальных цепочек компании (фаза 2 поверх Automation, см. lib/flows-engine.ts).
export async function GET() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const flows = await db.flow.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { runs: true } } },
  })
  return Response.json({ flows })
}

// POST: создать новую цепочку.
export async function POST(req: NextRequest) {
  const dbUser = await requireAdmin()
  if (!dbUser) return Response.json({ error: 'forbidden', message: 'Только владелец или админ может создавать ботов' }, { status: 403 })
  const addonBlocked = await gateAddon(dbUser.companyId, 'bots')
  if (addonBlocked) return addonBlocked

  const body = await req.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  const triggerType = body?.triggerType as AutomationTriggerType
  const triggerConfig = body?.triggerConfig ?? {}
  const nodes = body?.nodes ?? {}
  const startNodeId = body?.startNodeId

  if (!name) return Response.json({ error: 'invalid_name', message: 'Нужно название' }, { status: 400 })
  if (!TRIGGER_TYPES.includes(triggerType)) return Response.json({ error: 'invalid_trigger' }, { status: 400 })

  const nodesError = validateFlowNodes(nodes, startNodeId)
  if (nodesError) return Response.json({ error: 'invalid_nodes', message: nodesError }, { status: 400 })

  const flow = await db.flow.create({
    data: { companyId: dbUser.companyId, name, triggerType, triggerConfig, nodes, startNodeId },
  })
  return Response.json({ ok: true, flow })
}
