import { createRemoteJWKSet, jwtVerify } from 'jose'
import { db } from '@/lib/db'
import { auth } from './server'

// Вход для мобильного приложения: клиент получает JWT от Neon Auth (эндпоинт /token)
// и шлёт его в заголовке Authorization: Bearer <token>. Здесь токен проверяется
// локально по публичным ключам Neon (JWKS), без запроса в базу на каждый вызов.
// Веб-версия по-прежнему авторизуется по cookie через lib/auth/server.ts.

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null

function getJwks() {
  if (!jwks) {
    const base = process.env.NEON_AUTH_BASE_URL
    if (!base) throw new Error('NEON_AUTH_BASE_URL не задан')
    jwks = createRemoteJWKSet(new URL(`${base}/.well-known/jwks.json`))
  }
  return jwks
}

// Возвращает email из проверенного токена или null, если токена нет или он не подходит.
// Никогда не бросает наружу: при любой ошибке проверки — просто null (т.е. 401).
export async function emailFromBearer(req: Request): Promise<string | null> {
  const header = req.headers.get('authorization') ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(header)
  if (!match) return null
  try {
    const { payload } = await jwtVerify(match[1], getJwks())
    return typeof payload.email === 'string' ? payload.email : null
  } catch {
    return null
  }
}

// Общая проверка для всех мобильных роутов: достаёт email из токена и
// находит пользователя компании тем же способом, что requireCompanyUser на
// вебе (lib/auth/server.ts), только вход — bearer, а не cookie.
export async function requireMobileUser(req: Request) {
  const email = await emailFromBearer(req)
  if (!email) return null
  return db.user.findUnique({ where: { email } })
}

// Для роутов, которые используются и вебом (cookie), и мобильным
// приложением (bearer) — например, проксирование медиа из Meta. Сначала
// пробуем обычную веб-сессию (ничего не меняется для сайта), и только если
// её нет — bearer-токен.
export async function requireAnyUser(req: Request) {
  const { data: session } = await auth.getSession()
  if (session?.user?.email) {
    const user = await db.user.findUnique({ where: { email: session.user.email } })
    if (user) return user
  }
  return requireMobileUser(req)
}
