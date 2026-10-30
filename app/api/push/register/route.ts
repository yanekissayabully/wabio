import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'

export const runtime = 'nodejs'

// Формат токена Expo: ExponentPushToken[...] (или ExpoPushToken[...]).
// Проверяем, чтобы в таблицу не попадал мусор.
const TOKEN_RE = /^Expo(nent)?PushToken\[[^\]]+\]$/

// POST: приложение сообщает токен своего устройства. Вызывается со страницы
// сайта внутри WebView, поэтому авторизация обычная — cookie сессии.
// Если токен уже был у другого сотрудника (общий телефон, смена аккаунта) —
// переходит к текущему, иначе уведомления чужого чата приходили бы не тому человеку.
export async function POST(req: NextRequest) {
  const dbUser = await requireAnyUser(req)
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token : ''
  const platform = body?.platform === 'ios' || body?.platform === 'android' ? body.platform : null
  if (!TOKEN_RE.test(token)) return Response.json({ error: 'invalid_token' }, { status: 400 })

  await db.pushToken.upsert({
    where: { token },
    update: { userId: dbUser.id, platform },
    create: { userId: dbUser.id, token, platform },
  })
  return Response.json({ ok: true })
}

// DELETE: при выходе из аккаунта — чтобы уведомления больше не приходили на это устройство.
export async function DELETE(req: NextRequest) {
  const dbUser = await requireAnyUser(req)
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token : ''
  if (!token) return Response.json({ error: 'invalid_token' }, { status: 400 })

  await db.pushToken.deleteMany({ where: { token, userId: dbUser.id } })
  return Response.json({ ok: true })
}
