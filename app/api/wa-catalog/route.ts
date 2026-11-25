import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { CatalogError, catalogStatus, connectCatalog, setCatalogVisibility, syncCatalog } from '@/lib/wa-catalog'

export const runtime = 'nodejs'
export const maxDuration = 60

const isAdmin = (role: string) => role === 'OWNER' || role === 'ADMIN'
const fail = (e: unknown) =>
  e instanceof CatalogError
    ? Response.json({ error: e.code, message: e.message }, { status: e.code === 'permission' ? 403 : 400 })
    : (console.error('wa catalog failed:', e), Response.json({ error: 'failed', message: 'Не получилось, попробуйте позже' }, { status: 502 }))

// GET: каталог WhatsApp — привязан ли, виден ли в профиле, сколько товаров выгружено.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!isAdmin(user.role)) return Response.json({ error: 'forbidden' }, { status: 403 })
  const [synced, noPhoto, active] = await Promise.all([
    db.product.count({ where: { companyId: user.companyId, active: true, waStatus: 'synced' } }),
    db.product.count({ where: { companyId: user.companyId, active: true, imageUrl: null } }),
    db.product.count({ where: { companyId: user.companyId, active: true } }),
  ])
  try {
    return Response.json({ status: await catalogStatus(user.companyId), counts: { synced, noPhoto, active } })
  } catch (e) {
    if (e instanceof CatalogError && e.code === 'no_account') return Response.json({ status: null, counts: { synced, noPhoto, active }, message: e.message })
    return fail(e)
  }
}

// POST { action: 'connect', catalogId? } | { action: 'sync' } | { action: 'visibility', visible, cart }
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!isAdmin(user.role)) return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  try {
    if (body?.action === 'connect') return Response.json(await connectCatalog(user.companyId, typeof body.catalogId === 'string' && body.catalogId ? body.catalogId : undefined))
    if (body?.action === 'sync') return Response.json(await syncCatalog(user.companyId))
    if (body?.action === 'visibility') {
      await setCatalogVisibility(user.companyId, body.visible !== false, body.cart !== false)
      return Response.json({ ok: true })
    }
    return Response.json({ error: 'invalid' }, { status: 400 })
  } catch (e) {
    return fail(e)
  }
}
