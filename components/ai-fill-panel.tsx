'use client'

import { useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { money, paymentMethods, deliveryMethods } from '@/lib/deal-constants'

type Suggestion = { key: string; target: 'deal' | 'contact'; label: string; type: string; current: string | null; value: string; quote: string }

// Кнопка «Заполнить из переписки» в карточке сделки: AI читает чат и предлагает значения для полей сделки и контакта,
// менеджер снимает лишние галочки и применяет. Пустые поля отмечены сразу, замена уже заполненных — только вручную.
export function AiFillPanel({ dealId, onApplied }: { dealId: string; onApplied: () => void }) {
  const { t, tr, locale } = useLocale()
  const [state, setState] = useState<'idle' | 'loading' | 'review' | 'applying'>('idle')
  const [items, setItems] = useState<Suggestion[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const STD_LABEL: Record<string, string> = {
    'deal.budget': t('dealEditor.budget'),
    'deal.preorderAt': t('dealEditor.preorderDate'),
    'deal.paymentMethod': t('dealEditor.paymentMethod'),
    'deal.deliveryAddress': t('dealEditor.deliveryAddress'),
    'deal.deliveryMethod': t('dealEditor.deliveryMethod'),
    'contact.name': t('contactEditor.name'),
  }
  const OPTION_LABEL: Record<string, string> = Object.fromEntries([...paymentMethods(t), ...deliveryMethods(t)].map((o) => [o.key, o.label]))

  function show(s: Suggestion, v: string | null) {
    if (v == null) return '—'
    if (s.key === 'deal.budget') return money(Number(v), locale) ?? v
    if (s.key === 'deal.paymentMethod' || s.key === 'deal.deliveryMethod') return OPTION_LABEL[v] ?? v
    if (s.type === 'DATETIME') return v.replace('T', ' ')
    return v
  }

  async function suggest() {
    setState('loading')
    setError('')
    setNote('')
    const res = await fetch('/api/ai/fill', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId }) }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    if (!res?.ok) {
      setError(tr(j.message) || tr('AI временно недоступен, попробуйте позже'))
      setState('idle')
      return
    }
    const list: Suggestion[] = j.suggestions ?? []
    if (!list.length) {
      setNote(tr('AI не нашёл в переписке ничего нового для карточки'))
      setState('idle')
      return
    }
    setItems(list)
    setPicked(new Set(list.filter((s) => s.current == null).map((s) => s.key)))
    setState('review')
  }

  async function apply() {
    setState('applying')
    setError('')
    const chosen = items.filter((s) => picked.has(s.key)).map((s) => ({ key: s.key, value: s.value }))
    const res = await fetch('/api/ai/fill', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId, items: chosen }) }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    if (!res?.ok) {
      setError(tr('Не получилось применить, попробуйте ещё раз'))
      setState('review')
      return
    }
    setItems([])
    setState('idle')
    setNote(tr('Заполнено полей: {0}', String(j.applied?.length ?? 0)))
    onApplied()
  }

  const toggle = (key: string) => setPicked((prev) => {
    const next = new Set(prev)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  if (state === 'review' || state === 'applying') {
    return (
      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-primary"><Sparkles className="size-3.5" />{tr('AI нашёл в переписке')}</p>
        <div className="mt-2 flex flex-col gap-2">
          {items.map((s) => (
            <label key={s.key} className="flex cursor-pointer items-start gap-2 rounded-xl bg-card p-2.5">
              <input type="checkbox" checked={picked.has(s.key)} onChange={() => toggle(s.key)} className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-muted-foreground">{s.target === 'contact' ? `${tr('Контакт')} · ` : ''}{STD_LABEL[s.key] ?? s.label}</span>
                <span className="block text-sm font-medium">
                  {s.current != null && <span className="font-normal text-muted-foreground line-through">{show(s, s.current)}</span>}
                  {s.current != null && ' → '}
                  {show(s, s.value)}
                </span>
                {s.quote && <span className="mt-0.5 block truncate text-xs italic text-muted-foreground">«{s.quote}»</span>}
              </span>
            </label>
          ))}
        </div>
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        <div className="mt-3 flex gap-2">
          <button onClick={apply} disabled={state === 'applying' || picked.size === 0} className="flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {state === 'applying' && <Loader2 className="size-4 animate-spin" />}{tr('Применить')} ({picked.size})
          </button>
          <button onClick={() => { setItems([]); setState('idle') }} disabled={state === 'applying'} className="h-9 rounded-xl border border-border px-4 text-sm">{tr('Отмена')}</button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <button type="button" onClick={suggest} disabled={state === 'loading'} className="flex h-9 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-60">
        {state === 'loading' ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
        {state === 'loading' ? tr('AI читает переписку…') : tr('Заполнить из переписки')}
      </button>
      {note && <p className="mt-1.5 text-xs text-muted-foreground">{note}</p>}
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
    </div>
  )
}
