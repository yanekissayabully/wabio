import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { encodeBasket, parseBasket } from '@/lib/billing-catalog'

export const runtime = 'nodejs'

const PLANS = ['TRIAL', 'START', 'BUSINESS', 'PRO', 'ENTERPRISE']

// PATCH: сменить тариф компании — только администратор платформы
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const admin = await db.platformUser.findUnique({ where: { email: session.user.email } })
  if (!admin) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  // Корзина (lib/billing.ts): режим, сроки, места и опции — любое из полей можно прислать отдельно.
  if (body && ('billingMode' in body || 'trialEndsAt' in body || 'paidUntil' in body || 'paidSeats' in body || 'addons' in body)) {
    const data: Record<string, unknown> = {}
    if ('billingMode' in body) {
      if (body.billingMode !== 'LEGACY' && body.billingMode !== 'BASKET') return Response.json({ error: 'invalid_mode' }, { status: 400 })
      data.billingMode = body.billingMode
    }
    for (const key of ['trialEndsAt', 'paidUntil'] as const) {
      if (!(key in body)) continue
      if (body[key] === null || body[key] === '') data[key] = null
      else {
        const d = new Date(body[key])
        if (Number.isNaN(d.getTime())) return Response.json({ error: `invalid_${key}` }, { status: 400 })
        data[key] = d
      }
    }
    if ('paidSeats' in body) {
      const n = Number(body.paidSeats)
      if (!Number.isInteger(n) || n < 1 || n > 1000) return Response.json({ error: 'invalid_seats' }, { status: 400 })
      data.paidSeats = n
    }
    if ('addons' in body) {
      if (!Array.isArray(body.addons) || !body.addons.every((a: unknown) => typeof a === 'string')) return Response.json({ error: 'invalid_addons' }, { status: 400 })
      // Прогоняем через разбор корзины: лишнее и повторы отбрасываются, а если что-то отброшено — это ошибка запроса.
      const addons = encodeBasket(parseBasket(Array.from(new Set<string>(body.addons))))
      if (addons.length !== new Set(body.addons).size) return Response.json({ error: 'invalid_addons' }, { status: 400 })
      data.addons = addons
    }
    // Первая оплата — сразу по новым ценам; прежний тариф остаётся только у тех, кто уже платил по нему.
    if (data.paidUntil && !('addons' in body)) {
      const c = await db.company.findUnique({ where: { id }, select: { paidUntil: true, addons: true } })
      if (c && !c.paidUntil && c.addons.length === 0) data.addons = ['base']
    }
    const updated = await db.company.update({ where: { id }, data })
    return Response.json({ ok: true, company: updated })
  }

  const plan = String(body?.plan ?? '')
  if (!PLANS.includes(plan)) return Response.json({ error: 'invalid_plan' }, { status: 400 })

  const company = await db.company.update({ where: { id }, data: { plan: plan as any, planUpdatedAt: new Date() } })
  return Response.json({ ok: true, company })
}
