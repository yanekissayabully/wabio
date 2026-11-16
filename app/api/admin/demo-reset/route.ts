import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { resetDemo } from '@/lib/demo'

export const runtime = 'nodejs'
export const maxDuration = 60

// POST — только администратор платформы. Создаёт демо-компанию (если ещё нет) и сбрасывает её данные (lib/demo.ts).
export async function POST() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'forbidden' }, { status: 403 })
  const admin = await db.platformUser.findUnique({ where: { email: session.user.email } })
  if (!admin) return Response.json({ error: 'forbidden' }, { status: 403 })
  try {
    return Response.json({ ok: true, ...(await resetDemo()) })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }
}
