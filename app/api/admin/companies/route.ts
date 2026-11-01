import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requirePlatformAdmin() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.platformUser.findUnique({ where: { email: session.user.email } })
}

// GET: все компании платформы — только для администратора Wabio (не путать
// с OWNER компании-клиента). Биллинг ручной: продажа и счёт — в WhatsApp,
// тариф здесь просто фиксируется для учёта.
export async function GET() {
  const admin = await requirePlatformAdmin()
  if (!admin) return Response.json({ error: 'forbidden' }, { status: 403 })

  const companies = await db.company.findMany({
    where: { slug: { not: '__pending-deletion__' } }, // скрытая компания для аккаунтов в сроке удаления
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { users: true, whatsappAccounts: true, deals: true } },
    },
  })
  return Response.json({ companies })
}
