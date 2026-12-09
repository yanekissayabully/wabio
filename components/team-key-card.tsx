'use client'

import { useState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import type { TeamKeyStatus } from '@/lib/sales-call'

export type TeamKeyProps = TeamKeyStatus & { canManage: boolean }

// Ключ OpenAI команды Wabio для «Созвонов с AI»: вставить, заменить или убрать прямо в админке.
export function TeamKeyCard({ initial, onChange }: { initial: TeamKeyProps; onChange?: (configured: boolean) => void }) {
  const [status, setStatus] = useState(initial)
  const [editing, setEditing] = useState(!initial.configured)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(method: 'PUT' | 'DELETE') {
    setBusy(true)
    setError('')
    const res = await fetch('/api/admin/sales-calls/key', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method === 'PUT' ? JSON.stringify({ apiKey: value }) : undefined,
    }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    if (!res?.ok) {
      setError(j.message || 'Не получилось сохранить ключ, попробуйте ещё раз')
      return
    }
    setStatus({ ...j, canManage: status.canManage })
    setValue('')
    setEditing(!j.configured)
    onChange?.(!!j.configured)
  }

  return (
    <div className={`mt-4 rounded-[28px] border p-5 ${status.configured ? 'border-border bg-card' : 'border-amber-200 bg-amber-50'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <KeyRound className={`size-5 ${status.configured ? 'text-primary' : 'text-amber-700'}`} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Ключ OpenAI команды Wabio</p>
          <p className="text-sm text-muted-foreground">
            {status.configured
              ? <>Подключён: sk-…{status.last4}{status.source === 'env' ? ' (из переменной Vercel)' : status.updatedBy ? ` · вставил ${status.updatedBy}` : ''}. Расшифровка и разбор созвонов идут на нём.</>
              : 'Не подключён. Без него запись не расшифруется и разбор не запустится. Ключ хранится в базе зашифрованным и наружу не отдаётся.'}
          </p>
        </div>
        {status.configured && status.canManage && !editing && (
          <div className="flex gap-2">
            <button onClick={() => setEditing(true)} className="h-9 rounded-xl border border-border px-3 text-sm font-medium hover:bg-muted">Заменить</button>
            {status.source === 'admin' && (
              <button onClick={() => { if (confirm('Убрать ключ команды? Созвоны перестанут расшифровываться, пока не вставите новый.')) send('DELETE') }} disabled={busy} className="h-9 rounded-xl border border-border px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">Убрать</button>
            )}
          </div>
        )}
      </div>

      {editing && status.canManage && (
        <form onSubmit={(e) => { e.preventDefault(); send('PUT') }} className="mt-3 flex flex-col gap-2 md:flex-row">
          <input
            type="password"
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="sk-..."
            className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 font-mono text-sm outline-none focus:border-primary"
          />
          <button type="submit" disabled={busy || !value.trim()} className="flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {busy && <Loader2 className="size-4 animate-spin" />}Проверить и сохранить
          </button>
          {status.configured && (
            <button type="button" onClick={() => { setEditing(false); setValue(''); setError('') }} className="h-10 rounded-xl border border-border px-3 text-sm">Отмена</button>
          )}
        </form>
      )}
      {!status.canManage && !status.configured && (
        <p className="mt-2 text-sm text-amber-900">Вставить ключ может владелец или админ Wabio.</p>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
