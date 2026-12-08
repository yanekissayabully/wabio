'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { MessageCircle } from 'lucide-react'
import { Shell } from '@/components/site'
import { LanguageSwitcher } from '@/components/language-switcher'
import { useLocale } from '@/lib/i18n/context'
import { authClient } from '@/lib/auth/client'

export default function VerifyEmailPage() {
  return <Suspense><VerifyEmailForm /></Suspense>
}

function VerifyEmailForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const email = searchParams.get('email') ?? ''
  const next = searchParams.get('next') || '/inbox'
  const [otp, setOtp] = useState('')
  const [status, setStatus] = useState<'idle' | 'checking' | 'error' | 'resent'>('idle')
  const [message, setMessage] = useState('')
  const { t, tr } = useLocale()

  async function verify() {
    setStatus('checking')
    setMessage('')
    const { error } = await authClient.emailOtp.verifyEmail({ email, otp })
    if (error) {
      setStatus('error')
      setMessage(tr(error.message) || t('auth.verify.invalidCode'))
      return
    }
    router.push(next)
  }

  async function resend() {
    setStatus('checking')
    setMessage('')
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: next })
    if (error) {
      setStatus('error')
      setMessage(tr(error.message) || t('auth.verify.resendError'))
      return
    }
    setStatus('resent')
    setMessage(t('auth.verify.resent'))
  }

  return (
    <Shell>
      <main className="grid min-h-[calc(100vh-160px)] place-items-center px-5 py-16">
        <div className="w-full max-w-md rounded-[28px] border border-border bg-card p-7 shadow-xl">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-3 flex justify-end"><LanguageSwitcher /></div>
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><MessageCircle /></div>
            <h1 className="text-3xl font-semibold">{t('auth.verify.title')}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t('auth.verify.subtitle', { email: email || t('auth.verify.yourEmail') })}</p>
          </div>
          <div className="flex flex-col gap-4">
            <input
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              onKeyDown={(e) => e.key === 'Enter' && verify()}
              placeholder="000000"
              inputMode="numeric"
              className="h-14 rounded-xl border border-border bg-background text-center text-2xl font-semibold tracking-[0.5em] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
            {message && <p className={`text-sm ${status === 'error' ? 'text-red-600' : 'text-primary'}`}>{message}</p>}
            <button onClick={verify} disabled={status === 'checking' || otp.length !== 6} className="h-12 rounded-xl bg-primary font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
              {t('auth.verify.submit')}
            </button>
            <button onClick={resend} disabled={status === 'checking'} className="text-sm font-semibold text-primary transition hover:opacity-80 disabled:opacity-50">
              {t('auth.verify.resend')}
            </button>
          </div>
        </div>
      </main>
    </Shell>
  )
}
