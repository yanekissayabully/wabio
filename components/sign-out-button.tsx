'use client'

import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth/client'
import { useLocale } from '@/lib/i18n/context'

export function SignOutButton({ redirectTo = '/login' }: { redirectTo?: string } = {}) {
  const router = useRouter()
  const { t } = useLocale()
  return (
    <button
      onClick={async () => {
        await authClient.signOut()
        router.push(redirectTo)
        router.refresh()
      }}
      className="rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold transition hover:bg-muted"
    >
      {t('app.signOut')}
    </button>
  )
}
