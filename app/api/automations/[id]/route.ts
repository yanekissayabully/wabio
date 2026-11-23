import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import type { AutomationTriggerType } from '@prisma/client'

export const runtime = 'nodejs'

const TRIGGER_TYPES: AutomationTriggerType[] = ['KEYWORD', 'NEW_CONTACT', 'NO_REPLY_TIMEOUT', 'OUTSIDE_HOURS', 'CLIENT_SILENT', 'DOCUMENT_SIGNED', 'PAYMENT_RECEIVED']
const ACTION_TYPES = ['SEND_TEXT', 'SEND_TEMPLATE', 'ADD_TAG', 'ASSIGN', 'CREATE_TASK', 'MOVE_STAGE']

function validateActions(actions: unknown) {
  if (!Array.isArray(actions) || actions.length === 0) return false
  return actions.every((a) => a && typeof a === 'object' && ACTION_TYPES.includes((a as any).type))
}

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
    if (!validateActions(body.actions)) return Response.json({ error: 'invalid_actions', message: 'Нужно хотя бы одно действие' }, { status: 400 })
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
