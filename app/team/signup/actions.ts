'use server'

import { auth } from '@/lib/auth/server'
import { db } from '@/lib/db'
import { redirect } from 'next/navigation'

// Регистрация во внутреннюю команду Wabio — только по приглашению. Нет
// самостоятельного создания "компании" — это одна-единственная команда
// платформы, вступить в неё можно только по ссылке от OWNER/ADMIN.
export async function signUpPlatform(_prevState: { error?: string } | null, formData: FormData) {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const name = String(formData.get('name') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const inviteToken = String(formData.get('inviteToken') ?? '').trim()

  if (!inviteToken) return { error: 'Нужна ссылка-приглашение от команды Wabio' }

  const invite = await db.platformInvite.findUnique({ where: { token: inviteToken } })
  if (!invite || invite.acceptedAt) return { error: 'Приглашение недействительно или уже использовано' }
  if (invite.email !== email) return { error: `Приглашение выдано на другой email (${invite.email})` }

  const { error } = await auth.signUp.email({ email, name, password })
  if (error) return { error: error.message || 'Не удалось создать аккаунт' }

  await db.platformUser.upsert({
    where: { email },
    update: { name, role: invite.role },
    create: { email, name, role: invite.role },
  })
  await db.platformInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } })

  redirect(`/verify-email?email=${encodeURIComponent(email)}&next=/admin`)
}
