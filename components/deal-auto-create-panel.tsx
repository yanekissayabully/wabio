'use client'

import { useEffect, useState } from 'react'
import { useLocale } from '@/lib/i18n/context'

type Mode = 'ALWAYS' | 'ONLY_IF_NO_OPEN' | 'NEVER_IF_ANY'

function modes(t: (key: string) => string): { key: Mode; label: string; hint: string }[] {
  return [
    { key: 'ONLY_IF_NO_OPEN', label: t('dealAutoCreate.onlyIfNoOpen'), hint: t('dealAutoCreate.onlyIfNoOpenHint') },
    { key: 'ALWAYS', label: t('dealAutoCreate.always'), hint: t('dealAutoCreate.alwaysHint') },
    { key: 'NEVER_IF_ANY', label: t('dealAutoCreate.neverIfAny'), hint: t('dealAutoCreate.neverIfAnyHint') },
  ]
}

// Когда создавать сделку на входящее сообщение — раньше было жёстко зашито
// в вебхуке (только если нет открытой), теперь настраивается тут. Доступна
// только владельцу/администратору, читает/пишет Company.dealAutoCreateMode.
export function DealAutoCreatePanel() {
  const { t } = useLocale()
  const MODES = modes(t)
  const [mode, setMode] = useState<Mode | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/company-settings').then(async (res) => {
      if (res.ok) setMode((await res.json()).settings?.dealAutoCreateMode ?? 'ONLY_IF_NO_OPEN')
    })
  }, [])

  async function update(next: Mode) {
    setMode(next)
    setSaving(true)
    try {
      await fetch('/api/company-settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealAutoCreateMode: next }) })
    } finally {
      setSaving(false)
    }
  }

  if (!mode) return null

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('dealAutoCreate.title')}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t('dealAutoCreate.desc')}</p>
      <div className="mt-4 flex flex-col gap-2 text-sm">
        {MODES.map((m) => (
          <label key={m.key} className="flex items-start gap-2 rounded-xl border border-border p-3">
            <input type="radio" name="dealAutoCreateMode" disabled={saving} checked={mode === m.key} onChange={() => update(m.key)} className="mt-0.5" />
            <span>
              <span className="block font-medium">{m.label}</span>
              <span className="block text-xs text-muted-foreground">{m.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  )
}
