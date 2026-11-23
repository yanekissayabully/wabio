import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { gateAddon } from '@/lib/billing'
import { applyAutomationPlan } from '@/lib/ai-automations'

export const runtime = 'nodejs'

// POST { plan, enable } → { created }: создать правила из проверенного человеком плана (без вызова AI).
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const blocked = await gateAddon(user.companyId, 'automation')
  if (blocked) return blocked
  const body = await req.json().catch(() => null)
  if (!body?.plan) return Response.json({ error: 'missing_plan' }, { status: 400 })
  return Response.json(await applyAutomationPlan(user.companyId, body.plan, body.enable === true))
}
