'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLocale } from '@/lib/i18n/context'

type Account = { id: string; username: string | null; status: string }

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: 'bg-green-100 text-green-800',
  ERROR: 'bg-red-100 text-red-800',
  DISCONNECTED: 'bg-muted text-muted-foreground',
  PENDING: 'bg-amber-100 text-amber-800',
}

// Подключение Instagram Direct (вход через Instagram, см. lib/instagram.ts).
// Результат подключения приходит в адресе (?instagram=<код>) после возврата из Instagram.
export function InstagramPanel({ accounts }: { accounts: Account[] }) {
  const { t } = useLocale()
  const router = useRouter()
  const params = useSearchParams()
  const result = params.get('instagram')
  const [busy, setBusy] = useState<string | null>(null)

  async function disconnect(id: string) {
    if (!window.confirm(t('instagram.confirmDisconnect'))) return
    setBusy(id)
    try {
      await fetch(`/api/instagram/accounts/${id}`, { method: 'DELETE' })
      router.refresh()
    } finally {
      setBusy(null)
    }
  }

  const ok = result === 'connected'
  const known = ['connected', 'denied', 'taken', 'not_configured', 'exchange_failed', 'subscribe_failed', 'forbidden', 'bad_state']

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('instagram.title')}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t('instagram.desc')}</p>

      {result && known.includes(result) && (
        <p className={`mt-3 rounded-xl p-3 text-sm ${ok ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-900'}`}>{t(`instagram.result.${result}`)}</p>
      )}

      {accounts.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {accounts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm">
              <span className="font-medium">{a.username ? `@${a.username}` : 'Instagram'}</span>
              <span className="flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[a.status] ?? STATUS_STYLE.PENDING}`}>{t(`instagram.status.${a.status}`)}</span>
                {a.status !== 'DISCONNECTED' && (
                  <button onClick={() => disconnect(a.id)} disabled={busy !== null} className="text-xs font-semibold text-red-600 disabled:opacity-50">
                    {t('instagram.disconnect')}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      <a
        href="/api/instagram/connect"
        className="mt-4 inline-block rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-ink-foreground transition hover:opacity-90"
      >
        {accounts.length > 0 ? t('instagram.connectAnother') : t('instagram.connect')}
      </a>
      <p className="mt-2 text-xs text-muted-foreground">{t('instagram.hint')}</p>
    </div>
  )
}
