import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { canSeeContact } from '@/lib/chat-access'
import { CatalogError, sendProducts } from '@/lib/wa-catalog'

export const runtime = 'nodejs'

// POST { contactId, productIds, text }: карточки товаров из каталога в чат WhatsApp (клиент может положить в корзину).
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null)
  const contactId = String(body?.contactId ?? '')
  if (!contactId || !(await canSeeContact(user, contactId))) return Response.json({ error: 'forbidden' }, { status: 403 })
  const ids = Array.isArray(body?.productIds) ? (body.productIds as unknown[]).map(String).slice(0, 30) : []
  try {
    await sendProducts(user.companyId, contactId, ids, String(body?.text ?? ''), user.id)
    return Response.json({ ok: true })
  } catch (e) {
    if (e instanceof CatalogError) return Response.json({ error: e.code, message: e.message }, { status: 400 })
    console.error('send products failed:', e)
    return Response.json({ error: 'failed', message: 'Не удалось отправить' }, { status: 502 })
  }
}
