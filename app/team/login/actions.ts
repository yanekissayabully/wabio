'use server'

import { auth } from '@/lib/auth/server'
import { db } from '@/lib/db'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { redirect } from 'next/navigation'

// Вход для внутренней команды Wabio (не клиентов). Тот же провайдер сессий
// (Neon Auth), что и у клиентского /login, но доступ дальше в /admin
// проверяется только по членству в PlatformUser — обычный клиент, даже
// зная этот путь, просто получит отказ после входа.
export async function signInPlatform(_prevState: { error?: string } | null, formData: FormData) {
  const ip = await getClientIp()
  const allowed = await checkRateLimit(`platform-login:${ip}`, 10, 15 * 60 * 1000)
  if (!allowed) return { error: 'Слишком много попыток входа. Подождите немного и попробуйте снова.' }

  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')

  const { error } = await auth.signIn.email({ email, password })
  if (error) {
    if (error.message?.toLowerCase().includes('verif')) {
      redirect(`/verify-email?email=${encodeURIComponent(email)}&next=/admin`)
    }
    return { error: error.message || 'Не удалось войти' }
  }

  const platformUser = await db.platformUser.findUnique({ where: { email } })
  if (!platformUser) {
    return { error: 'У этого аккаунта нет доступа к команде Wabio' }
  }

  redirect('/admin')
}
