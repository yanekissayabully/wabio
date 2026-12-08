'use client'

import { useEffect, useRef, useState } from 'react'
import { Search, Package } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

export type ProductOpt = { id: string; name: string; price: number; unit: string; sku: string; category: string; imageUrl: string | null }

// Поиск по каталогу с выпадающим списком: выбрал — позиция добавилась (сделка, счёт, КП).
export function ProductPicker({ onPick, placeholder }: { onPick: (p: ProductOpt) => void; placeholder?: string }) {
  const { tr } = useLocale()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<ProductOpt[]>([])
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => {
      fetch(`/api/products?q=${encodeURIComponent(q)}`).then((r) => (r.ok ? r.json() : null)).then((d) => setList((d?.products ?? []).slice(0, 30))).catch(() => null)
    }, 200)
    return () => clearTimeout(t)
  }, [q, open])

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  return (
    <div ref={box} className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} placeholder={placeholder ?? tr("Добавить из каталога…")} className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-2.5 text-sm outline-none focus:border-primary" />
      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-card shadow-lg">
          {list.length === 0 && <p className="p-3 text-xs text-muted-foreground">{q ? tr("Ничего не нашлось") : tr("Каталог пуст — добавьте товары в Настройки → Каталог")}</p>}
          {list.map((p) => (
            <button key={p.id} type="button" onClick={() => { onPick(p); setQ(''); setOpen(false) }} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-muted">
              {p.imageUrl ? <img src={p.imageUrl} alt="" className="size-8 shrink-0 rounded-md object-cover" /> : <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted"><Package className="size-4 text-muted-foreground" /></span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{[p.category, p.sku].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="shrink-0 text-xs font-semibold">{p.price.toLocaleString('ru-RU')} ₸/{p.unit}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
