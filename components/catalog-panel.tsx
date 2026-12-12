'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useRef, useState } from 'react'
import { Package, Plus, Search, Loader2, ImagePlus, Trash2, X, ListPlus } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Product = { id: string; name: string; description: string; price: number; unit: string; sku: string; category: string; imageUrl: string | null; active: boolean; waStatus: string; waError: string }
type Draft = { name: string; description: string; price: string; unit: string; sku: string; category: string; imageUrl: string | null; active: boolean }

// Строка «Название — цена» или «Название; цена; категория» (так же через Tab — вставка из Excel/Google Таблиц).
export function parseProductLine(line: string): { name: string; price: number; category: string } | null {
  const t = line.trim()
  if (!t) return null
  const parts = t.split(/\t|;|\|/).map((x) => x.trim())
  let name = '', priceRaw = '', category = ''
  if (parts.length >= 2) [name, priceRaw, category = ''] = parts
  else {
    const m = t.match(/^(.+?)\s*[—–:-]\s*([\d\s]+)\s*(?:₸|тг|тенге)?\.?\s*$/i)
    if (!m) return null
    name = m[1]; priceRaw = m[2]
  }
  const price = Number(priceRaw.replace(/[\s₸]|тг|тенге/gi, ''))
  if (!name || !Number.isInteger(price) || price < 0) return null
  return { name: name.slice(0, 200), price, category: category.slice(0, 100) }
}

const empty: Draft = { name: '', description: '', price: '', unit: 'шт', sku: '', category: '', imageUrl: null, active: true }
const field = 'h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary'

// Настройки → Каталог: товары и услуги с ценами. Из каталога — позиции сделок, счета и КП, цены для AI-продавца,
// каталог в профиле WhatsApp.
export function CatalogPanel({ children }: { children?: React.ReactNode }) {
  const { tr } = useLocale()
  const [products, setProducts] = useState<Product[] | null>(null)
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null)
  // Быстрый ввод списком: каталог пустой — первые 10–20 позиций за минуту, без формы на каждую.
  const [bulk, setBulk] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkMsg, setBulkMsg] = useState('')
  const bulkRows = (bulk ?? '').split(/\r?\n/).filter((l) => l.trim())
  const bulkParsed = bulkRows.map(parseProductLine)
  async function addBulk() {
    setBulkBusy(true); setBulkMsg('')
    let ok = 0, failed = 0
    for (const row of bulkParsed) {
      if (!row) { failed++; continue }
      const res = await fetch('/api/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...row, unit: 'шт' }) }).catch(() => null)
      if (res?.ok) ok++; else failed++
    }
    setBulkBusy(false)
    load()
    if (!failed) { setBulk(null); return }
    setBulkMsg(tr("Добавлено {0}, не распознано или не сохранено {1} — проверьте эти строки", ok, failed))
    setBulk(bulkRows.filter((_, i) => !bulkParsed[i]).join('\n'))
  }

  const load = () => fetch('/api/products?all=1').then((r) => (r.ok ? r.json() : null)).then((d) => setProducts(d?.products ?? [])).catch(() => null)
  useEffect(() => { load() }, [])

  const shown = (products ?? []).filter((p) => !q.trim() || `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q.trim().toLowerCase()))
  const categories = [...new Set((products ?? []).map((p) => p.category).filter(Boolean))]

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-[28px] border border-border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Package className="size-5 text-primary" />{tr("Каталог товаров и услуг")}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{tr("Цены отсюда попадают в сделки, счета и КП, их называет AI-продавец, их можно выгрузить в каталог WhatsApp.")}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => { setBulk(''); setBulkMsg('') }} className="flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold"><ListPlus className="size-4" />{tr("Добавить списком")}</button>
            <button onClick={() => setEditing({ id: null, draft: { ...empty } })} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><Plus className="size-4" />{tr("Добавить")}</button>
          </div>
        </div>

        {bulk !== null && (
          <div className="mt-4 rounded-2xl border border-primary/20 bg-primary/5 p-4">
            <p className="text-sm font-semibold">{tr("Каждая позиция — с новой строки")}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{tr("«Название — цена» или «Название; цена; категория». Можно вставить столбцы из Excel или Google Таблиц. Фото добавите потом в карточке товара.")}</p>
            <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} rows={7} autoFocus placeholder={['Букет 25 роз — 18000', 'Букет 51 роза; 32000; Букеты', 'Открытка — 1000'].join('\n')}
              className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2 font-mono text-xs outline-none focus:border-primary" />
            {bulkRows.length > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {tr("Распознано {0} из {1}", bulkParsed.filter(Boolean).length, bulkRows.length)}
                {bulkParsed.some((r) => !r) && <span className="text-red-600"> · {tr("не понял: {0}", bulkRows.filter((_, i) => !bulkParsed[i]).slice(0, 3).join(' / '))}</span>}
              </p>
            )}
            {bulkMsg && <p className="mt-1 text-xs text-red-600">{bulkMsg}</p>}
            <div className="mt-3 flex gap-2">
              <button onClick={addBulk} disabled={bulkBusy || !bulkParsed.some(Boolean)} className="flex h-9 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                {bulkBusy && <Loader2 className="size-3.5 animate-spin" />}{tr("Добавить {0}", bulkParsed.filter(Boolean).length)}
              </button>
              <button onClick={() => setBulk(null)} disabled={bulkBusy} className="h-9 rounded-xl border border-border px-4 text-xs font-semibold">{tr("Отмена")}</button>
            </div>
          </div>
        )}

        {products && products.length > 0 && (
          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Поиск по названию, артикулу, категории")} className={`${field} w-full pl-9`} />
          </div>
        )}

        <ul className="mt-3 divide-y divide-border">
          {products?.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">{tr("Каталог пуст. Добавьте первые товары или услуги с ценами.")}</li>}
          {shown.map((p) => (
            <li key={p.id}>
              <button onClick={() => setEditing({ id: p.id, draft: { name: p.name, description: p.description, price: String(p.price), unit: p.unit, sku: p.sku, category: p.category, imageUrl: p.imageUrl, active: p.active } })} className={`flex w-full items-center gap-3 py-2.5 text-left ${p.active ? '' : 'opacity-50'}`}>
                {p.imageUrl ? <img src={p.imageUrl} alt="" className="size-11 shrink-0 rounded-xl object-cover" /> : <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted"><Package className="size-5 text-muted-foreground" /></span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[p.category, p.sku && tr("арт. {0}", p.sku), !p.active && tr("скрыт")].filter(Boolean).join(' · ')}
                    {p.waStatus === 'synced' && <span className="text-emerald-700">{" "}{tr("· в WhatsApp")}</span>}
                    {p.waStatus === 'error' && <span className="text-red-600"> · WhatsApp: {p.waError}</span>}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold">{p.price.toLocaleString('ru-RU')} ₸<span className="font-normal text-muted-foreground">/{p.unit}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {children}

      {editing && <ProductForm id={editing.id} initial={editing.draft} categories={categories} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
    </div>
  )
}

function ProductForm({ id, initial, categories, onClose, onSaved }: { id: string | null; initial: Draft; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const { tr } = useLocale()
  const [d, setD] = useState<Draft>(initial)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch })
  const priceError = priceProblem(d.price, tr)

  async function upload(file: File) {
    setUploading(true)
    setError('')
    const form = new FormData()
    form.append('file', file)
    const res = await fetch('/api/products/image', { method: 'POST', body: form }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) set({ imageUrl: j.url })
    else setError(tr(j.message) || tr("Не удалось загрузить фото"))
    setUploading(false)
  }

  async function save() {
    setBusy(true)
    setError('')
    const res = await fetch(id ? `/api/products/${id}` : '/api/products', { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...d, price: Number(d.price.replace(/\s/g, '')) }) }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    if (res?.ok) onSaved()
    else setError(tr(j.message) || tr("Не удалось сохранить"))
  }

  async function remove() {
    if (!id || !window.confirm(tr("Удалить «{0}» из каталога? В старых сделках и счетах позиция останется.", d.name))) return
    await fetch(`/api/products/${id}`, { method: 'DELETE' }).catch(() => null)
    onSaved()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-card p-5 shadow-2xl sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold">{id ? tr("Товар или услуга") : tr("Новая позиция")}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="rounded-full p-1.5 hover:bg-muted"><X className="size-4" /></button>
        </div>
        <div className="mt-4 flex gap-3">
          <button onClick={() => fileRef.current?.click()} className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl border border-dashed border-border bg-muted text-muted-foreground" title={tr("Фото")}>
            {uploading ? <Loader2 className="size-5 animate-spin" /> : d.imageUrl ? <img src={d.imageUrl} alt="" className="size-full object-cover" /> : <ImagePlus className="size-6" />}
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = '' }} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <input value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder={tr("Название")} className={field} />
            <div className="flex gap-2">
              <input value={d.price} onChange={(e) => set({ price: e.target.value })} inputMode="numeric" placeholder={tr("Цена ₸")} aria-invalid={!!priceError} className={`${field} min-w-0 flex-1 ${priceError ? 'border-red-400' : ''}`} />
              <input value={d.unit} onChange={(e) => set({ unit: e.target.value })} placeholder={tr("шт")} className={`${field} w-20`} />
            </div>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input value={d.category} onChange={(e) => set({ category: e.target.value })} list="catalog-categories" placeholder={tr("Категория")} className={field} />
          <datalist id="catalog-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          <input value={d.sku} onChange={(e) => set({ sku: e.target.value })} placeholder={tr("Артикул (как в Kaspi)")} className={field} />
        </div>
        <textarea value={d.description} onChange={(e) => set({ description: e.target.value })} rows={3} placeholder={tr("Описание: размеры, материал, что входит")} className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
        <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={d.active} onChange={(e) => set({ active: e.target.checked })} className="size-4" />{tr("Показывать (скрытые не видят AI и клиенты)")}</label>
        {priceError && <p className="mt-2 text-sm text-red-600">{priceError}</p>}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex items-center gap-2">
          <button onClick={save} disabled={busy || uploading || !d.name.trim() || !d.price.trim() || !!priceError} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy && <Loader2 className="size-4 animate-spin" />}{tr("Сохранить")}</button>
          {id && <button onClick={remove} className="ml-auto flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-50"><Trash2 className="size-4" />{tr("Удалить")}</button>}
        </div>
      </div>
    </div>
  )
}

// Цена — целое число тенге: «12,50», «12.5» и «-500» не исправляем молча (раньше получалось 1250 и 500), а объясняем.
export function priceProblem(raw: string, tr: (ru: string) => string = (ru) => ru) {
  const v = raw.replace(/\s/g, '')
  if (!v) return ''
  if (v.startsWith('-')) return tr("Цена не может быть меньше нуля")
  if (/[.,]/.test(v)) return tr("Цена — целое число тенге, без копеек")
  if (!/^\d+$/.test(v)) return tr("В цене могут быть только цифры")
  return ''
}
