'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from '@/lib/i18n/context'

type Account = { id: string; username: string | null; status: string }

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: 'bg-green-100 text-green-800',
  ERROR: 'bg-red-100 text-red-800',
  DISCONNECTED: 'bg-muted text-muted-foreground',
  PENDING: 'bg-amber-100 text-amber-800',
}

// Подключение Telegram-бота: токен от @BotFather. Логика — lib/telegram.ts и /api/telegram/accounts.
export function TelegramPanel({ accounts }: { accounts: Account[] }) {
  const { t } = useLocale()
  const router = useRouter()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  async function connect() {
    setBusy(true)
    setNote(null)
    try {
      const res = await fetch('/api/telegram/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      const json = await res.json().catch(() => ({}))
      if (res.ok && json.ok) {
        setNote({ ok: true, text: t('telegram.connected') })
        setToken('')
        router.refresh()
      } else {
        setNote({ ok: false, text: json.message || t('telegram.failed') })
      }
    } catch {
      setNote({ ok: false, text: t('telegram.networkError') })
    } finally {
      setBusy(false)
    }
  }

  async function disconnect(id: string) {
    if (!window.confirm(t('telegram.confirmDisconnect'))) return
    setBusy(true)
    try {
      await fetch(`/api/telegram/accounts/${id}`, { method: 'DELETE' })
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('telegram.title')}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t('telegram.desc')}</p>

      {accounts.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {accounts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm">
              {a.username ? (
                <a href={`https://t.me/${a.username}`} target="_blank" rel="noreferrer" className="font-medium text-primary">@{a.username}</a>
              ) : (
                <span className="font-medium">Telegram</span>
              )}
              <span className="flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[a.status] ?? STATUS_STYLE.PENDING}`}>{t(`telegram.status.${a.status}`)}</span>
                {a.status !== 'DISCONNECTED' && (
                  <button onClick={() => disconnect(a.id)} disabled={busy} className="text-xs font-semibold text-red-600 disabled:opacity-50">
                    {t('telegram.disconnect')}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      <ol className="mt-4 space-y-1 text-xs text-muted-foreground">
        <li>{t('telegram.step1')}</li>
        <li>{t('telegram.step2')}</li>
        <li>{t('telegram.step3')}</li>
      </ol>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder={t('telegram.tokenPlaceholder')}
          autoComplete="off"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-4 font-mono text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
        <button
          onClick={connect}
          disabled={busy || !token.trim()}
          className="h-11 shrink-0 rounded-full bg-ink px-6 text-sm font-semibold text-ink-foreground transition hover:opacity-90 disabled:opacity-50"
        >
          {busy ? t('telegram.connecting') : t('telegram.connect')}
        </button>
      </div>
      {note && <p className={`mt-3 rounded-xl p-3 text-sm ${note.ok ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-900'}`}>{note.text}</p>}
      <p className="mt-2 text-xs text-muted-foreground">{t('telegram.hint')}</p>
    </div>
  )
}
