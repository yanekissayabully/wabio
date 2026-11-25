'use client'

import { useEffect, useState } from 'react'
import { Trash2, Loader2 } from 'lucide-react'
import { ProductPicker } from '@/components/product-picker'
import { priceProblem } from '@/components/catalog-panel'

type Item = { productId: string | null; name: string; qty: string; unit: string; price: string }
const kzt = (n: number) => `${n.toLocaleString('ru-RU')} ₸`

// Товары и услуги в сделке: из каталога или вручную; сумма сделки считается сама и уходит в счёт и КП.
export function DealItems({ dealId, onBudget }: { dealId: string; onBudget?: (budget: number | null) => void }) {
  const [items, setItems] = useState<Item[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    fetch(`/api/deals/${dealId}/items`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      setItems((d?.items ?? []).map((i: { productId: string | null; name: string; qty: number; unit: string; price: number }) => ({ productId: i.productId, name: i.name, qty: String(i.qty), unit: i.unit, price: String(i.price) })))
    }).catch(() => setItems([]))
  }, [dealId])

  if (!items) return null
  const total = items.reduce((s, i) => s + Math.round((Number(i.qty) || 0) * (Number(i.price) || 0)), 0)
  const change = (next: Item[]) => { setItems(next); setDirty(true); setError('') }

  async function save() {
    setSaving(true)
    const res = await fetch(`/api/deals/${dealId}/items`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: items!.map((i) => ({ ...i, qty: Number(i.qty), price: Number(i.price) })) }) }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) { setDirty(false); onBudget?.(d.budget ?? null) } else setError(d.message || 'Не удалось сохранить')
    setSaving(false)
  }

  const input = 'h-8 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary'
  return (
    <div className="flex flex-col gap-2">
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[1fr_52px_72px_auto] items-center gap-1.5">
          <input value={it.name} onChange={(e) => change(items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className={input} />
          <input value={it.qty} onChange={(e) => change(items.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} inputMode="decimal" title="Количество" className={input} />
          <input value={it.price} onChange={(e) => change(items.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} inputMode="numeric" title={priceProblem(it.price) || 'Цена ₸'} aria-invalid={!!priceProblem(it.price)} className={`${input} ${priceProblem(it.price) ? 'border-red-400' : ''}`} />
          <button onClick={() => change(items.filter((_, j) => j !== i))} className="rounded-lg p-1 text-muted-foreground hover:bg-muted"><Trash2 className="size-3.5" /></button>
        </div>
      ))}
      <ProductPicker onPick={(p) => change([...items, { productId: p.id, name: p.name, qty: '1', unit: p.unit, price: String(p.price) }])} />
      <button onClick={() => change([...items, { productId: null, name: '', qty: '1', unit: 'шт', price: '' }])} className="w-fit text-xs font-semibold text-primary">+ своя позиция</button>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">Итого: {kzt(total)}</span>
        {dirty && (
          <button onClick={save} disabled={saving || items.some((i) => !!priceProblem(i.price))} className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50">
            {saving && <Loader2 className="size-3.5 animate-spin" />}Сохранить и пересчитать сумму
          </button>
        )}
      </div>
      {items.some((i) => !!priceProblem(i.price)) && <p className="text-xs text-red-600">Цена — целое число тенге от 0, без копеек</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
