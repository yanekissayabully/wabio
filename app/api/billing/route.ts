import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { ADDONS, BASE_PRICE_PER_SEAT, LIMITS_PER_SEAT, getBilling, getUsage, limitsFor, monthlyPrice } from '@/lib/billing'

export const runtime = 'nodejs'

// GET: состояние корзины компании — режим, срок, места, опции, использование и лимиты (для раздела «Тариф и оплата»).
export async function GET() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const user = await db.user.findUnique({ where: { email: session.user.email } })
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const billing = await getBilling(user.companyId)
  const [usage] = await Promise.all([getUsage(user.companyId)])
  return Response.json({
    billing,
    usage,
    limits: limitsFor(billing),
    monthly: billing.state === 'legacy' ? null : monthlyPrice(billing.seats, billing.addons),
    catalog: { basePricePerSeat: BASE_PRICE_PER_SEAT, limitsPerSeat: LIMITS_PER_SEAT, addons: ADDONS },
  })
}
