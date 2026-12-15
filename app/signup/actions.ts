'use server'

import { auth } from '@/lib/auth/server'
import { db } from '@/lib/db'
import { seedDefaultStages } from '@/lib/default-stages'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { TRIAL_DAYS } from '@/lib/billing'
import { redirect } from 'next/navigation'

// Neon Auth хранит саму identity (email/пароль/подтверждение) отдельно от
// нашей модели Company/User (таблицы neon_auth.* в той же базе) — читаем
// напрямую, отдельного клиента под это Neon Auth не даёт.
async function isEmailAlreadyVerified(email: string): Promise<boolean> {
  const rows = await db.$queryRaw<{ verified: boolean }[]>`
    SELECT "emailVerified" as verified FROM neon_auth."user" WHERE email = ${email} LIMIT 1
  `
  return rows[0]?.verified === true
}

export async function signUpWithEmail(_prevState: { error?: string } | null, formData: FormData) {
  const ip = await getClientIp()
  const allowed = await checkRateLimit(`signup:${ip}`, 5, 15 * 60 * 1000)
  if (!allowed) return { error: 'RATE_LIMITED' }

  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const name = String(formData.get('name') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const companyName = String(formData.get('companyName') ?? '').trim()
  const inviteToken = String(formData.get('inviteToken') ?? '').trim()

  let invite: Awaited<ReturnType<typeof db.invite.findUnique>> = null
  if (inviteToken) {
    invite = await db.invite.findUnique({ where: { token: inviteToken } })
    if (!invite || invite.acceptedAt) return { error: 'INVITE_INVALID' }
    if (invite.email !== email) return { error: `INVITE_WRONG_EMAIL:${invite.email}` }
  } else if (!companyName) {
    return { error: 'COMPANY_NAME_REQUIRED' }
  }

  // Без приглашения email должен быть свободен в НАШЕЙ базе — иначе повторная
  // регистрация молча переключает существующего сотрудника на новую компанию
  // (инцидент 09.09.2026, см. wabio-project-status.md).
  if (!invite) {
    const existing = await db.user.findUnique({ where: { email } })
    if (existing) return { error: 'ACCOUNT_ALREADY_EXISTS' }
  }

  // Второй, более коварный случай того же класса бага (инцидент 15.09.2026):
  // email уже подтверждён в Neon Auth (например, брошенная на середине
  // старая попытка регистрации), но строки в НАШЕЙ db.user ещё нет — проверка
  // выше её не ловит. auth.signUp.email() на уже подтверждённый email не
  // возвращает ошибку, но и не шлёт новый код (подтверждать нечего) — человек
  // зависал на /verify-email навсегда, ожидая письмо, которого не будет.
  // Раз подтверждать нечего — просто пропускаем шаг signUp/OTP и сразу
  // привязываем компанию, отправляя человека логиниться существующим паролем.
  const skipSignUp = await isEmailAlreadyVerified(email)

  if (!skipSignUp) {
    const { error } = await auth.signUp.email({ email, name, password })
    if (error) return { error: error.message || 'GENERIC_SIGNUP_ERROR' }
  }

  if (invite) {
    await db.user.upsert({
      where: { email },
      update: { companyId: invite.companyId, name, role: invite.role },
      create: { email, name, companyId: invite.companyId, role: invite.role },
    })
    await db.invite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } })
  } else {
    // Мостик между Neon Auth (управляет самим логином) и нашей моделью данных
    // (Company/User) — привязываем по email. Первый пользователь компании — OWNER.
    const baseSlug =
      companyName
        .toLowerCase()
        .replace(/[^a-z0-9а-яё]+/gi, '-')
        .replace(/(^-|-$)/g, '') || `company-${Date.now()}`

    // Регистрация ВСЕГДА создаёт новую компанию. Раньше здесь был upsert по slug:
    // если название давало уже занятый slug, человек молча попадал в чужую
    // существующую компанию — и сразу владельцем (инцидент 09.11.2026).
    // Теперь занятый slug просто получает суффикс -2, -3...
    let slug = baseSlug
    for (let n = 2; await db.company.findUnique({ where: { slug }, select: { id: true } }); n++) slug = `${baseSlug}-${n}`

    const company = await db.company.create({ data: { name: companyName, slug, billingMode: 'BASKET', addons: ['base'], trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 86_400_000) } })
    await db.user.upsert({
      where: { email },
      update: { companyId: company.id, name },
      create: { email, name, companyId: company.id, role: 'OWNER' },
    })
    await seedDefaultStages(company.id)
  }

  if (skipSignUp) redirect(`/login?accountReady=1`)

  // Verification required — Neon Auth уже отправила OTP-код на почту.
  redirect(`/verify-email?email=${encodeURIComponent(email)}`)
}
