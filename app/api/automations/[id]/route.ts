import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import type { AutomationTriggerType } from '@prisma/client'

export const runtime = 'nodejs'

import { TRIGGER_TYPES, validateActions } from '@/lib/automation-rules'

async function requireAdmin() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser || (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN')) return null
  return dbUser
}

// PATCH: включить/выключить, переименовать, поменять триггер или действия.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const dbUser = await requireAdmin()
  if (!dbUser) return Response.json({ error: 'forbidden' }, { status: 403 })

  const automation = await db.automation.findUnique({ where: { id } })
  if (!automation || automation.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}

  if (typeof body?.enabled === 'boolean') data.enabled = body.enabled
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim()
  if (body?.triggerType !== undefined) {
    if (!TRIGGER_TYPES.includes(body.triggerType)) return Response.json({ error: 'invalid_trigger' }, { status: 400 })
    data.triggerType = body.triggerType
  }
  if (body?.triggerConfig !== undefined) data.triggerConfig = body.triggerConfig
  if (body?.actions !== undefined) {
    const problem = await validateActions(body.actions)
    if (problem) return Response.json({ error: 'invalid_actions', message: problem }, { status: 400 })
    data.actions = body.actions
  }

  const updated = await db.automation.update({ where: { id }, data })
  return Response.json({ ok: true, automation: updated })
}

// DELETE: удалить правило целиком (история срабатываний уходит каскадом).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const dbUser = await requireAdmin()
  if (!dbUser) return Response.json({ error: 'forbidden' }, { status: 403 })

  const automation = await db.automation.findUnique({ where: { id } })
  if (!automation || automation.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.automation.delete({ where: { id } })
  return Response.json({ ok: true })
}
