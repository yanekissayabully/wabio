import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requirePlatformUser } from '@/lib/sales-call'

export const runtime = 'nodejs'

const STATUSES = ['live', 'done', 'applied']

// GET: созвон целиком — бриф и реплики (для восстановления страницы и опроса во время звонка).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  const call = await db.salesCall.findUnique({
    where: { id },
    include: { company: { select: { id: true, name: true } }, chunks: { orderBy: [{ offsetMs: 'asc' }, { createdAt: 'asc' }], select: { id: true, offsetMs: true, speaker: true, text: true } } },
  })
  if (!call) return Response.json({ error: 'not_found' }, { status: 404 })
  return Response.json({ call })
}

// PATCH: название, компания клиента, статус.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body) return Response.json({ error: 'bad_request' }, { status: 400 })
  const data: { title?: string; companyId?: string | null; status?: string } = {}
  if ('title' in body) data.title = String(body.title ?? '').trim().slice(0, 120)
  if ('companyId' in body) {
    const companyId = typeof body.companyId === 'string' && body.companyId ? body.companyId : null
    if (companyId && !(await db.company.findUnique({ where: { id: companyId }, select: { id: true } }))) {
      return Response.json({ error: 'company_not_found', message: 'Компания не найдена' }, { status: 404 })
    }
    data.companyId = companyId
  }
  if ('status' in body) {
    if (!STATUSES.includes(body.status)) return Response.json({ error: 'bad_status' }, { status: 400 })
    data.status = body.status
  }
  const call = await db.salesCall.update({ where: { id }, data }).catch(() => null)
  if (!call) return Response.json({ error: 'not_found' }, { status: 404 })
  return Response.json({ ok: true })
}
