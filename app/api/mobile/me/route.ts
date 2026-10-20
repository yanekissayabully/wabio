import { NextRequest } from 'next/server'
import { requireMobileUser } from '@/lib/auth/bearer'

export const runtime = 'nodejs'

// Кто я: для мобильного приложения. Вход — Bearer-токен, веб-cookie не используется.
// Нужен, чтобы экран входа мог проверить, что токен рабочий, и получить роль и компанию.
export async function GET(req: NextRequest) {
  const dbUser = await requireMobileUser(req)
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  return Response.json({
    user: { id: dbUser.id, name: dbUser.name, email: dbUser.email, role: dbUser.role, companyId: dbUser.companyId },
  })
}
