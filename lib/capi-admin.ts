import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

// Настройки Conversions API видят и меняют только владелец и администраторы.
export async function requireCompanyAdmin() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const user = await db.user.findUnique({ where: { email: session.user.email } })
  if (!user || (user.role !== 'OWNER' && user.role !== 'ADMIN')) return null
  return user
}
