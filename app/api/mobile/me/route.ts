import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { emailFromBearer } from '@/lib/auth/bearer'

export const runtime = 'nodejs'

// Кто я: для мобильного приложения. Вход — Bearer-токен, веб-cookie не используется.
// Нужен, чтобы экран входа мог проверить, что токен рабочий, и получить роль и компанию.
export async function GET(req: NextRequest) {
  const email = await emailFromBearer(req)
  if (!email) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, role: true, companyId: true },
  })
  if (!user) return Response.json({ error: 'no_company_user' }, { status: 403 })

  return Response.json({ user })
}
