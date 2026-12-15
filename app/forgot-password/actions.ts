'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth/server'
import { resetPasswordWithCode, revokeAllSessions, sendResetCode } from '@/lib/auth/password-reset'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

const WINDOW = 15 * 60 * 1000
const normalize = (v: FormDataEntryValue | null) => String(v ?? '').trim().toLowerCase()

async function requestOrigin() {
  const h = await headers()
  return h.get('origin') || 'https://wabio.kz'
}

// Коды ошибок переводит в текст страница (язык известен только клиенту).
export type RequestState = { sentTo?: string; sentAt?: number; error?: 'RATE_LIMITED' | 'SEND_FAILED' } | null

// Шаг 1: код на почту. Ответ одинаковый, есть такой аккаунт или нет.
export async function requestReset(_prev: RequestState, formData: FormData): Promise<RequestState> {
  const email = normalize(formData.get('email'))
  if (!email) return { error: 'SEND_FAILED' }
  const keep = _prev?.sentTo === email ? { sentTo: email, sentAt: _prev.sentAt } : {}
  const ip = await getClientIp()
  if (!(await checkRateLimit(`reset:${ip}`, 10, WINDOW)) || !(await checkRateLimit(`reset-mail:${email}`, 3, WINDOW))) return { ...keep, error: 'RATE_LIMITED' }
  try {
    const r = await sendResetCode(email, await requestOrigin())
    if (!r.ok) {
      console.error('password reset: code request failed', r.status, r.code)
      return { ...keep, error: r.status === 429 ? 'RATE_LIMITED' : 'SEND_FAILED' }
    }
  } catch (e) {
    console.error('password reset: code request failed', e)
    return { ...keep, error: 'SEND_FAILED' }
  }
  return { sentTo: email, sentAt: Date.now() }
}

export type ConfirmState = { error?: 'RATE_LIMITED' | 'INVALID_CODE' | 'TOO_MANY_ATTEMPTS' | 'PASSWORD_LENGTH' | 'FAILED' } | null

// Шаг 2: код и новый пароль. После смены закрываем старые входы и сразу входим.
export async function confirmReset(_prev: ConfirmState, formData: FormData): Promise<ConfirmState> {
  const email = normalize(formData.get('email'))
  const otp = String(formData.get('otp') ?? '').replace(/\D/g, '')
  const password = String(formData.get('password') ?? '')
  if (password.length < 8 || password.length > 128) return { error: 'PASSWORD_LENGTH' }
  if (!email || otp.length !== 6) return { error: 'INVALID_CODE' }

  const ip = await getClientIp()
  if (!(await checkRateLimit(`reset-code:${ip}`, 20, WINDOW)) || !(await checkRateLimit(`reset-code-mail:${email}`, 10, WINDOW))) return { error: 'RATE_LIMITED' }

  const origin = await requestOrigin()
  try {
    const r = await resetPasswordWithCode(email, otp, password, origin)
    if (!r.ok) {
      if (r.status === 429) return { error: 'RATE_LIMITED' }
      if (r.code === 'TOO_MANY_ATTEMPTS') return { error: 'TOO_MANY_ATTEMPTS' }
      if (r.code === 'PASSWORD_TOO_SHORT' || r.code === 'PASSWORD_TOO_LONG') return { error: 'PASSWORD_LENGTH' }
      if (r.code === 'INVALID_OTP' || r.code === 'OTP_EXPIRED' || r.code === 'USER_NOT_FOUND') return { error: 'INVALID_CODE' }
      console.error('password reset: failed', r.status, r.code)
      return { error: 'FAILED' }
    }
  } catch (e) {
    console.error('password reset: failed', e)
    return { error: 'FAILED' }
  }

  // Пароль уже сменён. Сбой дальше не повод показывать ошибку: человек войдёт новым паролем сам.
  const revoked = await revokeAllSessions(email, password, origin).catch(() => false)
  if (!revoked) console.error('password reset: old sessions were not revoked')
  const signedIn = await auth.signIn.email({ email, password }).then((r) => !r.error, () => false)
  redirect(signedIn ? '/inbox' : '/login?passwordReset=1')
}
