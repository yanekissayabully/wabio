'use client'

import Link from 'next/link'
import { Suspense, useActionState } from 'react'
import { useSearchParams } from 'next/navigation'
import { MessageCircle } from 'lucide-react'
import { Shell } from '@/components/site'
import { LanguageSwitcher } from '@/components/language-switcher'
import { useLocale } from '@/lib/i18n/context'
import { signInDemo, signInWithEmail } from './actions'

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>
}

function LoginForm() {
  const [state, formAction, isPending] = useActionState(signInWithEmail, null)
  const [demoState, demoAction, demoPending] = useActionState(signInDemo, null)
  const { t } = useLocale()
  // ?accountReady=1 — редирект из /signup, когда email уже был подтверждён
  // Neon Auth раньше (см. app/signup/actions.ts): подтверждать нечего, код
  // никто не пришлёт, компания уже привязана — просто нужно войти паролем.
  const params = useSearchParams()
  const accountReady = params.get('accountReady') === '1'
  // ?passwordReset=1 — пароль только что сменили (app/forgot-password), но войти автоматически не вышло.
  const passwordReset = params.get('passwordReset') === '1'

  return (
    <Shell>
      <main className="grid min-h-[calc(100vh-160px)] place-items-center px-5 py-16">
        <div className="w-full max-w-md rounded-[28px] border border-border bg-card p-7 shadow-xl">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-3 flex justify-end"><LanguageSwitcher /></div>
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><MessageCircle /></div>
            <h1 className="text-3xl font-semibold">{t('auth.login.title')}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t('auth.login.subtitle')}</p>
          </div>
          {accountReady && <p className="mb-4 rounded-xl bg-primary/10 p-3 text-sm text-foreground">{t('auth.login.accountReady')}</p>}
          {passwordReset && <p className="mb-4 rounded-xl bg-primary/10 p-3 text-sm text-foreground">{t('auth.login.passwordChanged')}</p>}
          <form action={formAction} className="flex flex-col gap-4">
            <input name="email" type="email" placeholder={t('auth.emailPlaceholder')} required className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
            <input name="password" type="password" placeholder={t('auth.passwordPlaceholder')} required className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
            <Link className="-mt-1 self-end text-sm font-semibold text-primary" href="/forgot-password">{t('auth.login.forgot')}</Link>
            {state?.error && <p className="text-sm text-red-600">{state.error === 'GENERIC_LOGIN_ERROR' ? t('auth.login.genericError') : state.error === 'RATE_LIMITED' ? t('auth.rateLimited') : state.error}</p>}
            <button type="submit" disabled={isPending} className="h-12 rounded-xl bg-primary font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
              {isPending ? t('auth.login.submitting') : t('auth.login.submit')}
            </button>
          </form>
          <div className="mt-5 text-center text-sm text-muted-foreground">
            {t('auth.login.noAccount')} <Link className="font-semibold text-primary" href="/signup">{t('auth.login.signupLink')}</Link>
          </div>
          <form action={demoAction} className="mt-5 border-t border-border pt-5 text-center">
            <button type="submit" disabled={demoPending} className="h-11 w-full rounded-xl border border-border text-sm font-semibold transition hover:bg-muted active:scale-[0.98] disabled:opacity-50">
              {demoPending ? t('auth.login.submitting') : t('auth.login.demo')}
            </button>
            <p className="mt-2 text-xs text-muted-foreground">{demoState?.error ? (demoState.error === 'RATE_LIMITED' ? t('auth.rateLimited') : t('auth.login.demoUnavailable')) : t('auth.login.demoHint')}</p>
          </form>
        </div>
      </main>
    </Shell>
  )
}
