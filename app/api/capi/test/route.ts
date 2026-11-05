import { NextRequest } from 'next/server'
import { requireCompanyAdmin } from '@/lib/capi-admin'
import { isCapiEvent, sendTestEvent } from '@/lib/capi'

export const runtime = 'nodejs'

// POST { ctwaClid, eventName, value? }: отправить тестовое событие в Meta с
// вручную введённым ctwa_clid. Результат попадёт и в журнал событий.
export async function POST(req: NextRequest) {
  const user = await requireCompanyAdmin()
  if (!user) return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const ctwaClid = typeof body?.ctwaClid === 'string' ? body.ctwaClid.trim() : ''
  if (!ctwaClid || !isCapiEvent(body?.eventName)) {
    return Response.json({ error: 'invalid_body', message: 'Нужны ctwaClid и допустимое событие' }, { status: 400 })
  }
  const value = typeof body.value === 'number' && body.value > 0 ? Math.round(body.value) : null
  const result = await sendTestEvent(user.companyId, { ctwaClid, eventName: body.eventName, value })
  return Response.json(result, { status: result.ok ? 200 : 502 })
}
