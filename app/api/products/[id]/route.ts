import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { sanitizeProduct } from '@/lib/catalog'

export const runtime = 'nodejs'

async function load(req: NextRequest, params: Promise<{ id: string }>) {
  const user = await requireAnyUser(req)
  if (!user) return { error: Response.json({ error: 'unauthorized' }, { status: 401 }) }
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return { error: Response.json({ error: 'forbidden', message: 'Каталог ведут владелец и админы' }, { status: 403 }) }
  const { id } = await params
  const product = await db.product.findUnique({ where: { id } })
  if (!product || product.companyId !== user.companyId) return { error: Response.json({ error: 'not_found' }, { status: 404 }) }
  return { user, product }
}

// PATCH: изменить товар целиком (те же поля, что при создании). Изменение сбрасывает отметку «выгружен в WhatsApp».
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load(req, params)
  if ('error' in r) return r.error
  const data = sanitizeProduct({ ...r.product, ...((await req.json().catch(() => ({}))) ?? {}) })
  if (typeof data === 'string') return Response.json({ error: 'invalid', message: data }, { status: 400 })
  const product = await db.product.update({ where: { id: r.product.id }, data: { ...data, waStatus: r.product.waStatus ? 'changed' : '', waError: '' } })
  return Response.json({ product })
}

// DELETE: удалить из каталога (в старых сделках позиции остаются с названием и ценой).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load(req, params)
  if ('error' in r) return r.error
  await db.product.delete({ where: { id: r.product.id } })
  return Response.json({ ok: true })
}
