import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { gateAddon } from '@/lib/billing'
import { auth } from '@/lib/auth/server'
import type { AutomationTriggerType } from '@prisma/client'
import type { AutomationAction } from '@/lib/automations-engine'

export const runtime = 'nodejs'

async function requireAdmin() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser || (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN')) return null
  return dbUser
}

const TRIGGER_TYPES: AutomationTriggerType[] = ['KEYWORD', 'NEW_CONTACT', 'NO_REPLY_TIMEOUT', 'OUTSIDE_HOURS', 'CLIENT_SILENT', 'DOCUMENT_SIGNED', 'PAYMENT_RECEIVED']
const ACTION_TYPES = ['SEND_TEXT', 'SEND_TEMPLATE', 'ADD_TAG', 'ASSIGN', 'CREATE_TASK', 'MOVE_STAGE']

function validateActions(actions: unknown): actions is AutomationAction[] {
  if (!Array.isArray(actions) || actions.length === 0) return false
  return actions.every((a) => a && typeof a === 'object' && ACTION_TYPES.includes((a as any).type))
}

// GET: список автоматизаций компании (правило-конструктор — плоские
// правила триггер→действия, см. lib/automations-engine.ts).
export async function GET() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const automations = await db.automation.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    include: { _count: { select: { runs: true } } },
  })
  return Response.json({ automations })
}

// POST: создать новую автоматизацию. Только владелец/админ — правило влияет
// на переписку всех сотрудников компании, не личная настройка.
export async function POST(req: NextRequest) {
  const dbUser = await requireAdmin()
  if (!dbUser) return Response.json({ error: 'forbidden', message: 'Только владелец или админ может создавать автоматизации' }, { status: 403 })
  const addonBlocked = await gateAddon(dbUser.companyId, 'automation')
  if (addonBlocked) return addonBlocked

  const body = await req.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  const triggerType = body?.triggerType as AutomationTriggerType
  const triggerConfig = body?.triggerConfig ?? {}
  const actions = body?.actions

  if (!name) return Response.json({ error: 'invalid_name', message: 'Нужно название' }, { status: 400 })
  if (!TRIGGER_TYPES.includes(triggerType)) return Response.json({ error: 'invalid_trigger' }, { status: 400 })
  if (!validateActions(actions)) return Response.json({ error: 'invalid_actions', message: 'Нужно хотя бы одно действие' }, { status: 400 })

  const count = await db.automation.count({ where: { companyId: dbUser.companyId } })
  const automation = await db.automation.create({
    data: { companyId: dbUser.companyId, name, triggerType, triggerConfig, actions, order: count },
  })
  return Response.json({ ok: true, automation })
}
