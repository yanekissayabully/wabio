'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useState } from 'react'
import { X, Plus, Trash2, Copy, ExternalLink, MessageSquarePlus, Loader2, FileSignature } from 'lucide-react'
import { ProductPicker } from '@/components/product-picker'
import { priceProblem } from '@/components/catalog-panel'
import { binProblem, parseQty, qtyProblem } from '@/lib/item-input'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type DocType = 'QUOTE' | 'INVOICE' | 'CONTRACT' | 'ACT'
type Doc = { id: string; type: DocType; number: number; status: 'DRAFT' | 'SENT' | 'SIGNED' | 'CANCELLED'; total: number; url: string; signPhrase: string; signedAt: string | null; createdAt: string }
type Item = { name: string; qty: string; unit: string; price: string }

const LABELS: Record<DocType, string> = { QUOTE: 'КП', INVOICE: 'Счёт на оплату', CONTRACT: 'Договор', ACT: 'Акт' }
const STATUS: Record<Doc['status'], [string, string]> = {
  DRAFT: ['Создан', 'bg-muted text-muted-foreground'],
  SENT: ['Отправлен', 'bg-primary/10 text-primary'],
  SIGNED: ['Подписан', 'bg-emerald-100 text-emerald-800'],
  CANCELLED: ['Отменён', 'bg-red-50 text-red-600'],
}
const kzt = (n: number) => `${n.toLocaleString('ru-RU')} ₸`
const emptyItem = (): Item => ({ name: '', qty: '1', unit: 'шт', price: '' })

// Документы по чату клиента: список с статусами и создание нового (КП, счёт, договор, акт).
// Ссылку менеджер вставляет в сообщение сам — так документ уходит в тот канал, где идёт переписка.
export function DocumentsModal({ contactId, contactName, onClose, onInsert }: { contactId: string; contactName: string; onClose: () => void; onInsert: (text: string) => void }) {
  const { tr, locale } = useLocale()
  const [docs, setDocs] = useState<Doc[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [type, setType] = useState<DocType>('INVOICE')
  const [clientName, setClientName] = useState(contactName)
  const [clientBin, setClientBin] = useState('')
  const [clientAddress, setClientAddress] = useState('')
  const [note, setNote] = useState('')
  const [items, setItems] = useState<Item[]>([emptyItem()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')

  async function load() {
    const d = await fetch(`/api/documents?contactId=${contactId}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    setDocs(d?.documents ?? [])
  }
  useEffect(() => { load() }, [contactId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Позиции сделки клиента — сразу в новый документ (если в сделке есть товары).
  useEffect(() => {
    if (!creating) return
    fetch(`/api/contacts/${contactId}/deal-items`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const rows: { name: string; qty: number; unit: string; price: number }[] = d?.items ?? []
      if (rows.length) setItems((cur) => (cur.length === 1 && !cur[0].name.trim() ? rows.map((r) => ({ name: r.name, qty: String(r.qty), unit: r.unit, price: String(r.price) })) : cur))
    }).catch(() => null)
  }, [creating, contactId])

  const total = items.reduce((s, i) => s + Math.round((parseQty(i.qty) || 0) * (Number(i.price) || 0)), 0)
  // Совсем пустая строка (как при открытии формы) не мешает; заполненная частично — ошибка, а не молчаливая потеря.
  const isBlank = (i: Item) => !i.name.trim() && !i.price.trim() && ['', '1'].includes(i.qty.trim())
  const rowProblem = (i: Item) => (isBlank(i) ? '' : !i.name.trim() ? tr("Укажите название позиции или удалите строку") : tr(qtyProblem(i.qty)) || priceProblem(i.price, tr))
  const filled = items.filter((i) => !isBlank(i))
  const formProblem = tr(binProblem(clientBin)) || items.map(rowProblem).find(Boolean) || (filled.length ? '' : tr("Добавьте хотя бы одну позицию"))

  async function create() {
    if (formProblem) { setError(formProblem); return }
    setBusy(true)
    setError('')
    const res = await fetch('/api/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contactId, type, clientName, clientBin, clientAddress, note, items: filled.map((i) => ({ name: i.name, qty: parseQty(i.qty), unit: i.unit, price: Number(i.price) })) }),
    }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) {
      setCreating(false)
      setItems([emptyItem()])
      setNote('')
      await load()
    } else setError(tr(data.message) || tr("Не удалось создать документ"))
    setBusy(false)
  }

  function insert(d: Doc) {
    const needsSign = d.type === 'CONTRACT' || d.type === 'ACT'
    // Только вставка в черновик. «Отправлен» сервер ставит сам, когда сообщение со ссылкой реально ушло (lib/document-sent.ts).
    // Текст уходит клиенту — по-русски, как и сам документ, на каком бы языке ни был интерфейс.
    onInsert(`${LABELS[d.type]} № ${d.number}: ${d.url}${needsSign ? '\nЧтобы подписать, откройте ссылку и нажмите «Подписать».' : ''}`)
    onClose()
  }

  async function cancel(d: Doc) {
    await fetch(`/api/documents/${d.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'CANCELLED' }) }).catch(() => null)
    load()
  }

  const input = 'h-9 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary'
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] bg-card p-5 shadow-2xl sm:rounded-[28px] sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><FileSignature className="size-5 text-primary" />{tr("Документы клиента")}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="rounded-full p-1.5 hover:bg-muted"><X className="size-4" /></button>
        </div>

        {!creating && (
          <>
            <button onClick={() => setCreating(true)} className="mt-4 flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><Plus className="size-4" />{tr("Новый документ")}</button>
            <ul className="mt-4 divide-y divide-border">
              {docs === null && <li className="py-3"><Loader2 className="size-4 animate-spin text-muted-foreground" /></li>}
              {docs?.length === 0 && <li className="py-3 text-sm text-muted-foreground">{tr("Документов ещё нет. Заполните реквизиты в Настройках → Документы, чтобы они попадали в шапку.")}</li>}
              {docs?.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{tr(LABELS[d.type])} № {d.number} · {kzt(d.total)}</p>
                    <p className="text-xs text-muted-foreground">{new Date(d.createdAt).toLocaleDateString(INTL_LOCALE[locale])}{d.signedAt ? tr(" · подписан {0}", new Date(d.signedAt).toLocaleString(INTL_LOCALE[locale])) : ''}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[d.status][1]}`}>{tr(STATUS[d.status][0])}</span>
                  {d.status !== 'CANCELLED' && (
                    <>
                      <button onClick={() => insert(d)} title={tr("Вставить ссылку в сообщение")} className="rounded-lg border border-border p-1.5 hover:bg-muted"><MessageSquarePlus className="size-4" /></button>
                      <button onClick={() => { navigator.clipboard?.writeText(d.url); setCopied(d.id) }} title={tr("Скопировать ссылку")} className="rounded-lg border border-border p-1.5 hover:bg-muted">{copied === d.id ? '✓' : <Copy className="size-4" />}</button>
                      <a href={d.url} target="_blank" rel="noreferrer" title={tr("Открыть")} className="rounded-lg border border-border p-1.5 hover:bg-muted"><ExternalLink className="size-4" /></a>
                      {d.status !== 'SIGNED' && <button onClick={() => cancel(d)} title={tr("Отменить")} className="rounded-lg border border-border p-1.5 text-red-600 hover:bg-red-50"><Trash2 className="size-4" /></button>}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        {creating && (
          <div className="mt-4 flex flex-col gap-3 text-sm">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(LABELS) as DocType[]).map((t) => (
                <button key={t} onClick={() => setType(t)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${type === t ? 'bg-ink text-ink-foreground' : 'border border-border'}`}>{tr(LABELS[t])}</button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder={tr("Клиент (ТОО, ИП или ФИО)")} className={`${input} sm:col-span-2`} />
              <input value={clientBin} onChange={(e) => setClientBin(e.target.value)} placeholder={tr("БИН / ИИН (12 цифр)")} aria-label={tr("БИН / ИИН")} inputMode="numeric" maxLength={15} aria-invalid={!!binProblem(clientBin)} title={binProblem(clientBin) || undefined} className={`${input} ${binProblem(clientBin) ? 'border-red-400' : ''}`} />
              <input value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} placeholder={tr("Адрес клиента (необязательно)")} className={`${input} sm:col-span-3`} />
            </div>
            {type === 'QUOTE' && <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={tr("Что сделаем, сроки, условия")} className="rounded-lg border border-border bg-background px-2.5 py-2 text-sm outline-none focus:border-primary" />}

            <p className="font-semibold">{tr("Позиции")}</p>
            <ProductPicker onPick={(p) => setItems((s) => [...s.filter((x) => x.name.trim()), { name: p.name, qty: '1', unit: p.unit, price: String(p.price) }])} />
            {items.map((it, i) => (
              <div key={i} className="grid grid-cols-[1fr_64px_64px_96px_auto] gap-1.5">
                <input value={it.name} onChange={(e) => setItems((s) => s.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder={tr("Наименование")} aria-label={tr("Наименование")} className={input} />
                <input value={it.qty} onChange={(e) => setItems((s) => s.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} inputMode="decimal" aria-label={tr("Количество")} aria-invalid={!isBlank(it) && !!qtyProblem(it.qty)} className={`${input} ${!isBlank(it) && qtyProblem(it.qty) ? 'border-red-400' : ''}`} />
                <input value={it.unit} onChange={(e) => setItems((s) => s.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} aria-label={tr("Единица")} className={input} />
                <input value={it.price} onChange={(e) => setItems((s) => s.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} inputMode="numeric" placeholder={tr("Цена ₸")} aria-label={tr("Цена")} aria-invalid={!!priceProblem(it.price, tr)} className={`${input} ${priceProblem(it.price, tr) ? 'border-red-400' : ''}`} />
                <button onClick={() => setItems((s) => (s.length > 1 ? s.filter((_, j) => j !== i) : s))} aria-label={tr("Удалить позицию")} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"><Trash2 className="size-4" /></button>
              </div>
            ))}
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <button onClick={() => setItems((s) => [...s, emptyItem()])} className="flex items-center gap-1 text-xs font-semibold text-primary"><Plus className="size-3.5" />{tr("Позиция")}</button>
              </span>
              <p className="font-semibold">{tr("Итого:")}{" "}{kzt(total)}</p>
            </div>
            {(error || (formProblem && formProblem !== 'Добавьте хотя бы одну позицию' ? formProblem : '')) && <p className="text-xs text-red-600">{error || formProblem}</p>}
            <div className="flex gap-2">
              <button onClick={create} disabled={busy || !!formProblem} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy && <Loader2 className="size-4 animate-spin" />}{tr("Создать")}</button>
              <button onClick={() => setCreating(false)} className="h-10 rounded-xl border border-border px-4 text-sm font-semibold">{tr("Назад")}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
