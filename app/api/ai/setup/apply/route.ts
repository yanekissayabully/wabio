import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { applySetupPlan } from '@/lib/ai-setup'
import { aiErrorResponse } from '@/lib/ai'

export const runtime = 'nodejs'

// POST { plan, parts, target: { pipelineId? | newName? } } → { report }: применить план (то, что человек проверил и отметил).
// Без вызова AI. Этапы — в новую воронку или в существующую (сделки переносятся по target.mapping).
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (!body?.plan) return Response.json({ error: 'missing_plan' }, { status: 400 })
  const p = body.parts ?? {}
  const parts = { stages: p.stages !== false, dealFields: p.dealFields !== false, tags: p.tags !== false, quickReplies: p.quickReplies !== false }
  const t = body.target ?? {}
  // mapping: { id старого этапа: номер этапа плана } — куда перенести сделки, если в воронке они уже есть.
  const mapping = t.mapping && typeof t.mapping === 'object' && !Array.isArray(t.mapping)
    ? Object.fromEntries(Object.entries(t.mapping as Record<string, unknown>).filter(([, v]) => Number.isInteger(v)).slice(0, 100)) as Record<string, number>
    : undefined
  const target = { pipelineId: typeof t.pipelineId === 'string' && t.pipelineId ? t.pipelineId : null, newName: typeof t.newName === 'string' ? t.newName : undefined, mapping }
  try {
    return Response.json({ report: await applySetupPlan(user.companyId, body.plan, parts, target) })
  } catch (e) {
    return aiErrorResponse(e)
  }
}
