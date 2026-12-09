import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requirePlatformUser } from '@/lib/sales-call'

export const runtime = 'nodejs'

// GET: последние созвоны. POST: начать новый (компанию клиента можно выбрать сразу или позже).
export async function GET() {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  const calls = await db.salesCall.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, title: true, status: true, createdBy: true, createdAt: true, costUsd: true, company: { select: { name: true } }, _count: { select: { chunks: true } } },
  })
  return Response.json({ calls })
}

export async function POST(req: NextRequest) {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const title = String(body?.title ?? '').trim().slice(0, 120)
  const companyId = typeof body?.companyId === 'string' && body.companyId ? body.companyId : null
  if (companyId && !(await db.company.findUnique({ where: { id: companyId }, select: { id: true } }))) {
    return Response.json({ error: 'company_not_found', message: 'Компания не найдена' }, { status: 404 })
  }
  const call = await db.salesCall.create({ data: { title, companyId, createdBy: me.email } })
  return Response.json({ id: call.id })
}
