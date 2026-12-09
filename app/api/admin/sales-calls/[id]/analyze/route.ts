import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { analyzeCall, callErrorResponse, requirePlatformUser } from '@/lib/sales-call'

export const runtime = 'nodejs'
export const maxDuration = 120

// POST {mode: live|final}: AI разбирает разговор и обновляет бриф, ТЗ и план CRM.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  if (!(await db.salesCall.findUnique({ where: { id }, select: { id: true } }))) return Response.json({ error: 'not_found' }, { status: 404 })
  const body = await req.json().catch(() => ({}))
  const mode = body?.mode === 'final' ? 'final' : 'live'
  try {
    const brief = await analyzeCall(id, mode)
    const call = await db.salesCall.findUnique({ where: { id }, select: { costUsd: true, analyzedAt: true } })
    return Response.json({ brief, costUsd: call?.costUsd ?? 0, analyzedAt: call?.analyzedAt })
  } catch (e) {
    return callErrorResponse(e)
  }
}
