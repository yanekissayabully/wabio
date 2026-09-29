'use client'

import Link from 'next/link'
import { Suspense, useActionState, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { MessageCircle } from 'lucide-react'
import { Shell } from '@/components/site'
import { LanguageSwitcher } from '@/components/language-switcher'
import { useLocale } from '@/lib/i18n/context'
import { signUpWithEmail } from './actions'

export default function SignUpPage() {
  return <Suspense><SignUpForm /></Suspense>
}

// Сервер-экшен (actions.ts) не может дёрнуть t() у клиента — сессия языка
// в localStorage. Поэтому возвращает коды ('INVITE_INVALID' и т.п.) или
// готовое сообщение от Neon Auth (обычно уже по-английски, не переводим —
// сторонний текст), а перевод кода в текст — уже здесь, на клиенте.
function formatSignupError(error: string, t: (key: string, vars?: Record<string, string>) => string): string {
  if (error === 'INVITE_INVALID') return t('auth.signup.inviteInvalidError')
  if (error.startsWith('INVITE_WRONG_EMAIL:')) return t('auth.signup.inviteWrongEmail', { email: error.slice('INVITE_WRONG_EMAIL:'.length) })
  if (error === 'COMPANY_NAME_REQUIRED') return t('auth.signup.companyNameRequired')
  if (error === 'ACCOUNT_ALREADY_EXISTS') return t('auth.signup.accountAlreadyExists')
  if (error === 'GENERIC_SIGNUP_ERROR') return t('auth.signup.genericError')
  if (error === 'RATE_LIMITED') return t('auth.rateLimited')
  return error
}

function SignUpForm() {
  const [state, formAction, isPending] = useActionState(signUpWithEmail, null)
  const searchParams = useSearchParams()
  const inviteToken = searchParams.get('invite') ?? ''
  const [invite, setInvite] = useState<{ companyName: string; email: string } | 'invalid' | null>(null)
  const { t } = useLocale()

  useEffect(() => {
    if (!inviteToken) return
    fetch(`/api/team/invite/${inviteToken}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setInvite({ companyName: data.companyName, email: data.email }))
      .catch(() => setInvite('invalid'))
  }, [inviteToken])

  return (
    <Shell>
      <main className="grid min-h-[calc(100vh-160px)] place-items-center px-5 py-16">
        <div className="w-full max-w-md rounded-[28px] border border-border bg-card p-7 shadow-xl">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-3 flex justify-end"><LanguageSwitcher /></div>
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><MessageCircle /></div>
            <h1 className="text-3xl font-semibold">{t('auth.signup.title')}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {invite && invite !== 'invalid' ? t('auth.signup.subtitleInvite', { company: invite.companyName }) : t('auth.signup.subtitleDefault')}
            </p>
          </div>
          {invite === 'invalid' && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">{t('auth.signup.inviteInvalid')}</p>}
          <form action={formAction} className="flex flex-col gap-4">
            <input type="hidden" name="inviteToken" value={invite && invite !== 'invalid' ? inviteToken : ''} />
            <input name="name" placeholder={t('auth.namePlaceholder')} required className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
            <input
              name="email"
              type="email"
              placeholder={t('auth.emailPlaceholder')}
              required
              defaultValue={invite && invite !== 'invalid' ? invite.email : ''}
              readOnly={!!(invite && invite !== 'invalid')}
              className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30 read-only:bg-muted"
            />
            {!(invite && invite !== 'invalid') && (
              <input name="companyName" placeholder={t('auth.signup.companyPlaceholder')} required className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
            )}
            <input name="password" type="password" placeholder={t('auth.passwordPlaceholder')} required minLength={8} className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
            <label className="flex gap-2 text-xs text-muted-foreground"><input type="checkbox" required /> {t('auth.signup.termsLabel')}</label>
            {state?.error && <p className="text-sm text-red-600">{formatSignupError(state.error, t)}</p>}
            <button type="submit" disabled={isPending} className="h-12 rounded-xl bg-primary font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
              {isPending ? t('auth.signup.submitting') : t('auth.signup.submit')}
            </button>
          </form>
          <div className="mt-5 text-center text-sm text-muted-foreground">
            {t('auth.signup.haveAccount')} <Link className="font-semibold text-primary" href="/login">{t('auth.signup.loginLink')}</Link>
          </div>
        </div>
      </main>
    </Shell>
  )
}
