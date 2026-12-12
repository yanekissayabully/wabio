'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Pack = { key: string; title: string; templates: { key: string; displayName: string; category: string; text: string }[] }
type Account = { id: string; displayPhoneNumber: string | null }

// Готовый набор шаблонов под нишу: выбрать нужные и отправить на модерацию Meta одной кнопкой.
export function TemplatePackPicker({ whatsappAccounts, onDone }: { whatsappAccounts: Account[]; onDone: () => void }) {
  const { tr } = useLocale()
  const [packs, setPacks] = useState<Pack[]>([])
  const [packKey, setPackKey] = useState('flowers')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [accountId, setAccountId] = useState(whatsappAccounts[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')

  useEffect(() => { fetch('/api/templates/pack').then((r) => (r.ok ? r.json() : null)).then((d) => setPacks(d?.packs ?? [])) }, [])
  const pack = packs.find((p) => p.key === packKey)
  useEffect(() => { if (pack) setPicked(new Set(pack.templates.map((t) => t.key))) }, [packKey, packs.length]) // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    setBusy(true)
    setResult('')
    const res = await fetch('/api/templates/pack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ whatsappAccountId: accountId, pack: packKey, keys: [...picked] }) })
    const d = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setResult(tr(d.message) || tr('Не получилось сохранить')); return }
    const parts = [
      d.created?.length ? tr('Отправлено на модерацию: {0}', d.created.length) : '',
      d.skipped?.length ? tr('уже были: {0}', d.skipped.length) : '',
      ...(d.failed ?? []).map((f: { name: string; message: string }) => `${f.name}: ${f.message}`),
    ].filter(Boolean)
    setResult(parts.join(' · '))
    onDone()
  }

  if (!whatsappAccounts.length) return <p className="mt-4 text-sm text-muted-foreground">{tr('Сначала подключите номер WhatsApp.')}</p>
  return (
    <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-border p-4">
      <p className="text-xs text-muted-foreground">{tr('Готовые тексты, которые обычно проходят модерацию Meta. Проверка занимает от нескольких минут до суток; статус появится в списке.')}</p>
      <div className="flex flex-wrap gap-2">
        <select value={packKey} onChange={(e) => setPackKey(e.target.value)} className="h-9 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary">
          {packs.map((p) => <option key={p.key} value={p.key}>{tr(p.title)}</option>)}
        </select>
        {whatsappAccounts.length > 1 && (
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="h-9 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary">
            {whatsappAccounts.map((a) => <option key={a.id} value={a.id}>{a.displayPhoneNumber ?? a.id}</option>)}
          </select>
        )}
      </div>
      {pack?.templates.map((t) => (
        <label key={t.key} className="flex items-start gap-2 rounded-xl border border-border p-2.5 text-sm">
          <input type="checkbox" checked={picked.has(t.key)} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(t.key); else n.delete(t.key); return n })} className="mt-0.5 size-4" />
          <span className="min-w-0">
            <span className="font-medium">{t.displayName}</span>
            <span className="ml-1.5 text-[11px] text-muted-foreground">{t.category === 'MARKETING' ? tr('реклама') : tr('сервисный')}</span>
            <span className="mt-0.5 block whitespace-pre-wrap text-xs text-muted-foreground">{t.text}</span>
          </span>
        </label>
      ))}
      <button onClick={submit} disabled={busy || !picked.size || !accountId} className="flex h-10 items-center justify-center gap-2 self-start rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        {busy && <Loader2 className="size-4 animate-spin" />}{tr('Отправить на модерацию ({0})', picked.size)}
      </button>
      {result && <p className="text-xs">{result}</p>}
    </div>
  )
}
