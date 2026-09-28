import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// POST: клиент открыл виджет поддержки — гасит непрочитанный бейдж на кнопке.
export async function POST() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  await db.supportThread.updateMany({ where: { companyId: dbUser.companyId }, data: { clientReadAt: new Date() } })
  return Response.json({ ok: true })
}
