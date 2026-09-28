import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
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

// PATCH: включить/выключить, переименовать, поменять триггер или граф шагов.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const dbUser = await requireAdmin()
  if (!dbUser) return Response.json({ error: 'forbidden' }, { status: 403 })

  const flow = await db.flow.findUnique({ where: { id } })
  if (!flow || flow.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}

  if (typeof body?.enabled === 'boolean') data.enabled = body.enabled
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim()
  if (body?.triggerType !== undefined) {
    if (!TRIGGER_TYPES.includes(body.triggerType)) return Response.json({ error: 'invalid_trigger' }, { status: 400 })
    data.triggerType = body.triggerType
  }
  if (body?.triggerConfig !== undefined) data.triggerConfig = body.triggerConfig
  if (body?.nodes !== undefined || body?.startNodeId !== undefined) {
    const nodes = body?.nodes ?? flow.nodes
    const startNodeId = body?.startNodeId ?? flow.startNodeId
    const nodesError = validateFlowNodes(nodes, startNodeId)
    if (nodesError) return Response.json({ error: 'invalid_nodes', message: nodesError }, { status: 400 })
    data.nodes = nodes
    data.startNodeId = startNodeId
  }

  const updated = await db.flow.update({ where: { id }, data })
  return Response.json({ ok: true, flow: updated })
}

// DELETE: удалить цепочку целиком (прогоны уходят каскадом).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const dbUser = await requireAdmin()
  if (!dbUser) return Response.json({ error: 'forbidden' }, { status: 403 })

  const flow = await db.flow.findUnique({ where: { id } })
  if (!flow || flow.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.flow.delete({ where: { id } })
  return Response.json({ ok: true })
}
