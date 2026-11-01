'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth/client'
import { useLocale } from '@/lib/i18n/context'

type Info = { mode: 'self' | 'company' | 'blocked'; companyName: string; graceDays: number }

// Удаление своего аккаунта (требование App Store / Google Play). Что именно
// произойдёт и что нужно ввести для подтверждения — решает сервер
// (GET /api/account/delete), см. lib/account-deletion.ts.
export function DeleteAccountPanel({ email }: { email: string }) {
  const { t } = useLocale()
  const router = useRouter()
  const [info, setInfo] = useState<Info | null>(null)
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/account/delete').then(async (res) => {
      if (res.ok) setInfo(await res.json())
    })
  }, [])

  if (!info) return null
  const expected = info.mode === 'company' ? info.companyName : email

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/account/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm }) })
      if (!res.ok) {
        setError(t(res.status === 400 ? 'deleteAccount.mismatch' : 'deleteAccount.failed'))
        return
      }
      await authClient.signOut().catch(() => null)
      router.push('/login')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-[28px] border border-red-300/60 bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('deleteAccount.title')}</h3>
      {info.mode === 'blocked' ? (
        <p className="mt-2 text-sm text-muted-foreground">{t('deleteAccount.blocked')}</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(info.mode === 'company' ? 'deleteAccount.descCompany' : 'deleteAccount.descSelf').replace('{days}', String(info.graceDays))}
          </p>
          {!open ? (
            <button onClick={() => setOpen(true)} className="mt-4 rounded-full border border-red-400 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50">
              {t('deleteAccount.button')}
            </button>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              <label className="text-sm font-medium">
                {t(info.mode === 'company' ? 'deleteAccount.typeCompany' : 'deleteAccount.typeEmail').replace('{value}', expected)}
                <input
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="off"
                  className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
              </label>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex gap-2">
                <button
                  onClick={submit}
                  disabled={busy || confirm.trim().toLowerCase() !== expected.trim().toLowerCase()}
                  className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-40"
                >
                  {t('deleteAccount.confirm')}
                </button>
                <button
                  onClick={() => {
                    setOpen(false)
                    setConfirm('')
                    setError(null)
                  }}
                  className="rounded-full border border-border px-4 py-2 text-sm font-semibold"
                >
                  {t('deleteAccount.cancel')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
