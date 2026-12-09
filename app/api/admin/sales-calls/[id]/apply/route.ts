import { NextRequest } from 'next/server'
import { applyCall, callErrorResponse, requirePlatformUser } from '@/lib/sales-call'

export const runtime = 'nodejs'

// POST {parts}: применить собранную по созвону CRM к компании клиента (только по кнопке сотрудника Wabio).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const p = body?.parts ?? {}
  const parts = { stages: !!p.stages, dealFields: !!p.dealFields, tags: !!p.tags, quickReplies: !!p.quickReplies, knowledge: !!p.knowledge }
  if (!Object.values(parts).some(Boolean)) return Response.json({ error: 'nothing', message: 'Отметьте, что применить' }, { status: 400 })
  try {
    return Response.json({ report: await applyCall(id, parts) })
  } catch (e) {
    return callErrorResponse(e)
  }
}
