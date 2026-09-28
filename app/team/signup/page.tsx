'use client'

import Link from 'next/link'
import { Suspense, useActionState, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { Shell } from '@/components/site'
import { signUpPlatform } from './actions'

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Владелец',
  ADMIN: 'Админ',
  ACCOUNTANT: 'Бухгалтер',
  DEVELOPER: 'Разработчик',
  SUPPORT: 'Тех. поддержка',
}

export default function TeamSignUpPage() {
  return <Suspense><TeamSignUpForm /></Suspense>
}

function TeamSignUpForm() {
  const [state, formAction, isPending] = useActionState(signUpPlatform, null)
  const searchParams = useSearchParams()
  const inviteToken = searchParams.get('invite') ?? ''
  const [invite, setInvite] = useState<{ email: string; role: string } | 'invalid' | null>(null)

  useEffect(() => {
    if (!inviteToken) { setInvite('invalid'); return }
    fetch(`/api/platform-team/invite/${inviteToken}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setInvite({ email: data.email, role: data.role }))
      .catch(() => setInvite('invalid'))
  }, [inviteToken])

  const ready = invite && invite !== 'invalid'

  return (
    <Shell>
      <main className="grid min-h-[calc(100vh-160px)] place-items-center px-5 py-16">
        <div className="w-full max-w-md rounded-[28px] border border-border bg-card p-7 shadow-xl">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-foreground text-background"><ShieldCheck /></div>
            <h1 className="text-3xl font-semibold">Команда Wabio</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {ready ? `Приглашение с ролью «${ROLE_LABELS[invite.role] ?? invite.role}»` : 'Регистрация только по приглашению.'}
            </p>
          </div>
          {invite === 'invalid' && (
            <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">Эта ссылка-приглашение недействительна, уже использована или отсутствует. Попросите OWNER/ADMIN команды Wabio выслать новую.</p>
          )}
          {ready && (
            <form action={formAction} className="flex flex-col gap-4">
              <input type="hidden" name="inviteToken" value={inviteToken} />
              <input name="name" placeholder="Имя" required className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
              <input name="email" type="email" value={invite.email} readOnly className="h-12 rounded-xl border border-border bg-muted px-4 text-sm outline-none" />
              <input name="password" type="password" placeholder="Пароль" required minLength={8} className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
              {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
              <button type="submit" disabled={isPending} className="h-12 rounded-xl bg-foreground font-semibold text-background transition active:scale-[0.98] disabled:opacity-50">
                {isPending ? 'Создаём…' : 'Создать аккаунт'}
              </button>
            </form>
          )}
          <div className="mt-5 text-center text-sm text-muted-foreground">
            Уже есть аккаунт? <Link className="font-semibold text-primary" href="/team/login">Войти</Link>
          </div>
        </div>
      </main>
    </Shell>
  )
}
