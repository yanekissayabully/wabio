import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { applySetupPlan } from '@/lib/ai-setup'

export const runtime = 'nodejs'

// POST { plan, parts } → { report }: применить план (то, что человек проверил и отметил). Без вызова AI.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (!body?.plan) return Response.json({ error: 'missing_plan' }, { status: 400 })
  const p = body.parts ?? {}
  const parts = { stages: p.stages !== false, dealFields: p.dealFields !== false, tags: p.tags !== false, quickReplies: p.quickReplies !== false }
  return Response.json({ report: await applySetupPlan(user.companyId, body.plan, parts) })
}
