'use server'

import { auth } from '@/lib/auth/server'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { redirect } from 'next/navigation'
import { demoCredentials, resetDemo } from '@/lib/demo'

export async function signInWithEmail(_prevState: { error?: string } | null, formData: FormData) {
  const ip = await getClientIp()
  const allowed = await checkRateLimit(`login:${ip}`, 10, 15 * 60 * 1000)
  if (!allowed) return { error: 'RATE_LIMITED' }

  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')

  const { error } = await auth.signIn.email({ email, password })
  if (error) {
    if (error.message?.toLowerCase().includes('verif')) {
      redirect(`/verify-email?email=${encodeURIComponent(email)}`)
    }
    return { error: error.message || 'GENERIC_LOGIN_ERROR' }
  }

  redirect('/inbox')
}

// «Посмотреть демо»: вход в публичную демо-компанию без регистрации (lib/demo.ts).
export async function signInDemo(_prevState: { error?: string } | null) {
  const ip = await getClientIp()
  const allowed = await checkRateLimit(`demo:${ip}`, 20, 15 * 60 * 1000)
  if (!allowed) return { error: 'RATE_LIMITED' }
  const creds = demoCredentials()
  if (!creds) return { error: 'DEMO_UNAVAILABLE' }
  let { error } = await auth.signIn.email(creds)
  if (error) {
    // Демо ещё не создано (первый запуск) — заводим компанию и вход и пробуем ещё раз.
    try {
      await resetDemo()
    } catch (e) {
      console.error('resetDemo failed:', e)
      return { error: 'DEMO_UNAVAILABLE' }
    }
    ;({ error } = await auth.signIn.email(creds))
    if (error) return { error: 'DEMO_UNAVAILABLE' }
  }
  redirect('/inbox')
}
