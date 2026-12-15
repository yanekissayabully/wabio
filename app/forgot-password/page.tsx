'use client'

import Link from 'next/link'
import { Suspense, useActionState, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Eye, EyeOff, MessageCircle } from 'lucide-react'
import { Shell } from '@/components/site'
import { LanguageSwitcher } from '@/components/language-switcher'
import { useLocale } from '@/lib/i18n/context'
import { confirmReset, requestReset } from './actions'

const FIELD = 'h-12 w-full rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30'
const SUBMIT = 'h-12 rounded-xl bg-primary font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50'
const RESEND_SECONDS = 60

export default function ForgotPasswordPage() {
  return <Suspense><ForgotPasswordForm /></Suspense>
}

function ForgotPasswordForm() {
  const { t } = useLocale()
  const initialEmail = useSearchParams().get('email') ?? ''
  const [request, requestAction, requesting] = useActionState(requestReset, null)
  const [confirm, confirmAction, confirming] = useActionState(confirmReset, null)
  const [otherEmail, setOtherEmail] = useState(false)
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [wait, setWait] = useState(0)

  const sentTo = request?.sentTo
  const sentAt = request?.sentAt
  // Новое письмо: прежний код больше не подходит, повторная отправка — через минуту.
  useEffect(() => {
    if (!sentAt) return
    setOtherEmail(false)
    setOtp('')
    setWait(RESEND_SECONDS)
    const timer = setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(timer)
  }, [sentAt])

  const requestError = request?.error && t(request.error === 'RATE_LIMITED' ? 'auth.rateLimited' : 'auth.reset.sendError')
  const confirmError =
    confirm?.error &&
    t({ RATE_LIMITED: 'auth.rateLimited', INVALID_CODE: 'auth.verify.invalidCode', TOO_MANY_ATTEMPTS: 'auth.reset.tooManyAttempts', PASSWORD_LENGTH: 'auth.reset.passwordLength', FAILED: 'auth.reset.failed' }[confirm.error])
  const codeStep = !!sentTo && !otherEmail

  return (
    <Shell>
      <main className="grid min-h-[calc(100vh-160px)] place-items-center px-5 py-16">
        <div className="w-full max-w-md rounded-[28px] border border-border bg-card p-7 shadow-xl">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-3 flex justify-end"><LanguageSwitcher /></div>
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><MessageCircle /></div>
            <h1 className="text-3xl font-semibold">{t(codeStep ? 'auth.reset.codeTitle' : 'auth.reset.title')}</h1>
            <p className="mt-2 break-words text-sm text-muted-foreground">{codeStep ? t('auth.reset.codeSubtitle', { email: sentTo }) : t('auth.reset.subtitle')}</p>
          </div>

          {!codeStep ? (
            <form action={requestAction} className="flex flex-col gap-4">
              <input name="email" type="email" aria-label={t('auth.emailPlaceholder')} placeholder={t('auth.emailPlaceholder')} autoComplete="email" defaultValue={sentTo ?? initialEmail} required className={FIELD} />
              {requestError && <p role="alert" className="text-sm text-red-600">{requestError}</p>}
              <button type="submit" disabled={requesting} className={SUBMIT}>{t(requesting ? 'auth.reset.sending' : 'auth.reset.send')}</button>
            </form>
          ) : (
            <>
              <form action={confirmAction} className="flex flex-col gap-4">
                <input type="hidden" name="email" value={sentTo} />
                <input
                  name="otp"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  aria-label={t('auth.reset.codeLabel')}
                  placeholder="000000"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  className="h-14 rounded-xl border border-border bg-background text-center text-2xl font-semibold tracking-[0.5em] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
                <div>
                  <div className="relative">
                    <input
                      name="password"
                      type={visible ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      aria-label={t('auth.reset.newPassword')}
                      placeholder={t('auth.reset.newPassword')}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      maxLength={128}
                      className={`${FIELD} pr-12`}
                    />
                    <button type="button" onClick={() => setVisible((v) => !v)} aria-label={t(visible ? 'auth.reset.hidePassword' : 'auth.reset.showPassword')} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted-foreground transition hover:text-foreground">
                      {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">{t('auth.reset.passwordHint')}</p>
                </div>
                {confirmError && <p role="alert" className="text-sm text-red-600">{confirmError}</p>}
                <button type="submit" disabled={confirming || otp.length !== 6 || password.length < 8} className={SUBMIT}>{t(confirming ? 'auth.reset.saving' : 'auth.reset.save')}</button>
              </form>
              <p className="mt-5 text-center text-xs text-muted-foreground">{t('auth.reset.noMail')}</p>
              {requestError && <p role="alert" className="mt-2 text-center text-sm text-red-600">{requestError}</p>}
              <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
                <form action={requestAction}>
                  <input type="hidden" name="email" value={sentTo} />
                  <button type="submit" disabled={requesting || wait > 0} className="font-semibold text-primary transition hover:opacity-80 disabled:opacity-50">{wait > 0 ? t('auth.reset.resendIn', { sec: String(wait) }) : t('auth.verify.resend')}</button>
                </form>
                <button type="button" onClick={() => setOtherEmail(true)} className="font-semibold text-primary transition hover:opacity-80">{t('auth.reset.otherEmail')}</button>
              </div>
            </>
          )}

          <div className="mt-6 border-t border-border pt-5 text-center text-sm">
            <Link className="font-semibold text-primary" href="/login">{t('auth.reset.backToLogin')}</Link>
          </div>
        </div>
      </main>
    </Shell>
  )
}
