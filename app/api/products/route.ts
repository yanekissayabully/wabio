import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { sanitizeProduct } from '@/lib/catalog'

export const runtime = 'nodejs'

const MAX_PRODUCTS = 5000

// GET ?q=&all=1: каталог компании (по умолчанию только активные; all=1 — для настройки каталога).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const url = new URL(req.url)
  const q = url.searchParams.get('q')?.trim() ?? ''
  const all = url.searchParams.get('all') === '1'
  const products = await db.product.findMany({
    where: {
      companyId: user.companyId,
      ...(all ? {} : { active: true }),
      ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { sku: { contains: q, mode: 'insensitive' } }, { category: { contains: q, mode: 'insensitive' } }] } : {}),
    },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
    take: q ? 50 : MAX_PRODUCTS,
  })
  return Response.json({ products })
}

// POST: новый товар или услуга (владелец и админ).
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden', message: 'Каталог ведут владелец и админы' }, { status: 403 })
  const data = sanitizeProduct((await req.json().catch(() => ({}))) ?? {})
  if (typeof data === 'string') return Response.json({ error: 'invalid', message: data }, { status: 400 })
  if ((await db.product.count({ where: { companyId: user.companyId } })) >= MAX_PRODUCTS) return Response.json({ error: 'limit', message: `Не больше ${MAX_PRODUCTS} позиций` }, { status: 409 })
  const product = await db.product.create({ data: { ...data, companyId: user.companyId } })
  return Response.json({ product })
}
