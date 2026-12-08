'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useState } from 'react'
import { X, Loader2, Package, Send } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Product = { id: string; name: string; price: number; unit: string; imageUrl: string | null; waStatus: string; category: string; sku: string }

// Карточки товаров из каталога WhatsApp в чат: клиент открывает товар, кладёт в корзину и отправляет заказ.
export function SendProductsModal({ contactId, onClose, onSent }: { contactId: string; onClose: () => void; onSent: () => void }) {
  const { tr } = useLocale()
  const [products, setProducts] = useState<Product[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/products').then((r) => (r.ok ? r.json() : null)).then((d) => setProducts((d?.products ?? []).filter((p: Product) => p.waStatus === 'synced' || !!p.sku))).catch(() => setProducts([]))
  }, [])

  async function send() {
    setBusy(true)
    setError('')
    const res = await fetch('/api/wa-catalog/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contactId, productIds: [...picked], text }) }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    if (res?.ok) { onSent(); onClose() } else setError(tr(j.message) || tr("Не удалось отправить"))
  }

  const shown = (products ?? []).filter((p) => !q.trim() || `${p.name} ${p.category}`.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-[28px] bg-card p-5 shadow-2xl sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Package className="size-5 text-primary" />{tr("Товары в чат")}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="rounded-full p-1.5 hover:bg-muted"><X className="size-4" /></button>
        </div>
        {!products ? (
          <Loader2 className="mt-4 size-4 animate-spin text-muted-foreground" />
        ) : products.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{tr("В каталоге WhatsApp пока нет товаров. Добавьте товары с фото и выгрузите их: Настройки → Каталог → «Выгрузить товары в WhatsApp».")}</p>
        ) : (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Поиск")} className="mt-3 h-9 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
            <ul className="mt-2 flex-1 divide-y divide-border overflow-y-auto">
              {shown.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-2">
                    <input type="checkbox" checked={picked.has(p.id)} onChange={() => { const n = new Set(picked); if (n.has(p.id)) n.delete(p.id); else if (n.size < 30) n.add(p.id); setPicked(n) }} className="size-4" />
                    {p.imageUrl ? <img src={p.imageUrl} alt="" className="size-10 rounded-lg object-cover" /> : <span className="size-10 rounded-lg bg-muted" />}
                    <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                    <span className="shrink-0 text-xs font-semibold">{p.price.toLocaleString('ru-RU')} ₸</span>
                  </label>
                </li>
              ))}
            </ul>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder={tr("Текст к подборке (необязательно)")} className="mt-3 h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <button onClick={send} disabled={busy || picked.size === 0} className="mt-3 flex h-10 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}{tr("Отправить")}{" "}{picked.size ? `(${picked.size})` : ''}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
