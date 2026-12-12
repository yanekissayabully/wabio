'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useState } from 'react'
import { X, Wallet, Loader2, Check, Ban, Plus } from 'lucide-react'
import { priceProblem } from '@/components/catalog-panel'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Method = 'CASH' | 'TRANSFER' | 'KASPI' | 'CARD' | 'OTHER'
type Payment = { id: string; amount: number; kind: 'PAYMENT' | 'REFUND'; method: Method; status: 'PENDING' | 'CONFIRMED' | 'REJECTED'; source: string; receiptNo: string | null; note: string; check: { sellerBinMatch: boolean | null; problems?: string[] } | null; createdAt: string }
type Summary = { dealId: string | null; budget: number | null; paid: number; due: number | null; payments: Payment[] }

const METHODS: Record<Method, string> = { KASPI: 'Kaspi', CASH: 'Наличные', TRANSFER: 'Перевод', CARD: 'Карта', OTHER: 'Другое' }
const kzt = (n: number) => `${n.toLocaleString('ru-RU')} ₸`

// Оплаты по сделке клиента: сумма сделки, оплачено, долг; чеки Kaspi из чата ждут подтверждения; ручные отметки.
export function PaymentsModal({ contactId, onClose }: { contactId: string; onClose: () => void }) {
  const { tr, locale } = useLocale()
  const [s, setS] = useState<Summary | null>(null)
  const [adding, setAdding] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<Method>('KASPI')
  const [refund, setRefund] = useState(false)
  const [note, setNote] = useState('')
  const [budget, setBudget] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    const d: Summary | null = await fetch(`/api/payments?contactId=${contactId}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    setS(d)
    if (d?.budget != null) setBudget(String(d.budget))
  }
  useEffect(() => { load() }, [contactId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function saveBudget() {
    if (!s?.dealId) return
    if (priceProblem(budget, tr)) { setError(priceProblem(budget, tr)); return }
    const v = Number(budget.replace(/\s/g, ''))
    await fetch(`/api/deals/${s.dealId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ budget: Number.isFinite(v) && v > 0 ? v : null }) }).catch(() => null)
    load()
  }

  async function add() {
    setBusy(true)
    setError('')
    const res = await fetch('/api/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contactId, amount: Number(amount.replace(/\s/g, '')), method, kind: refund ? 'REFUND' : 'PAYMENT', note }) }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) {
      setAdding(false)
      setAmount('')
      setNote('')
      setRefund(false)
      load()
    } else setError(tr(data.message) || tr("Не удалось сохранить"))
    setBusy(false)
  }

  async function decide(p: Payment, decision: 'CONFIRMED' | 'REJECTED') {
    let fixed: number | undefined
    const problems = p.check?.problems ?? []
    const warning = [tr("В чеке есть замечания:"), ...problems.map((x) => `• ${tr(x)}`), '', tr("Подтвердить оплату всё равно?")].join('\n')
    if (decision === 'CONFIRMED' && problems.length && !window.confirm(warning)) return
    if (decision === 'CONFIRMED' && p.amount <= 0) {
      const v = Number(window.prompt(tr("Сумма в чеке не распознана. Сколько оплачено, ₸?")) ?? '')
      if (!Number.isFinite(v) || v <= 0) return
      fixed = v
    }
    await fetch(`/api/payments/${p.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, amount: fixed }) }).catch(() => null)
    load()
  }

  const input = 'h-9 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary'
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[28px] bg-card p-5 shadow-2xl sm:rounded-[28px] sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Wallet className="size-5 text-primary" />{tr("Оплата")}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="rounded-full p-1.5 hover:bg-muted"><X className="size-4" /></button>
        </div>

        {!s ? (
          <Loader2 className="mt-4 size-4 animate-spin text-muted-foreground" />
        ) : (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{tr("Сумма сделки")}</p>
                {s.dealId ? (
                  <input value={budget} onChange={(e) => { setBudget(e.target.value); setError('') }} onBlur={saveBudget} inputMode="numeric" placeholder="—" aria-invalid={!!priceProblem(budget, tr)} className={`mt-1 w-full bg-transparent text-center text-base font-semibold outline-none ${priceProblem(budget, tr) ? 'text-red-600' : ''}`} />
                ) : <p className="mt-1 font-semibold">—</p>}
              </div>
              <div className="rounded-2xl border border-border p-3"><p className="text-xs text-muted-foreground">{tr("Оплачено")}</p><p className="mt-1 text-base font-semibold text-emerald-700">{kzt(s.paid)}</p></div>
              <div className="rounded-2xl border border-border p-3"><p className="text-xs text-muted-foreground">{tr("Долг")}</p><p className={`mt-1 text-base font-semibold ${s.due ? 'text-red-600' : ''}`}>{s.due === null ? '—' : kzt(s.due)}</p></div>
            </div>

            {!adding ? (
              <button onClick={() => setAdding(true)} className="mt-4 flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><Plus className="size-4" />{tr("Отметить оплату")}</button>
            ) : (
              <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-border p-4 text-sm">
                <div className="flex flex-wrap gap-2">
                  <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" placeholder={tr("Сумма ₸")} aria-invalid={!!priceProblem(amount, tr)} className={`${input} w-32 ${priceProblem(amount, tr) ? 'border-red-400' : ''}`} />
                  <select value={method} onChange={(e) => setMethod(e.target.value as Method)} className={input}>
                    {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{tr(v)}</option>)}
                  </select>
                  <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} />{tr("Возврат")}</label>
                </div>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr("Комментарий (необязательно)")} className={input} />
                {priceProblem(amount, tr) && <p className="text-xs text-red-600">{priceProblem(amount, tr)}</p>}
                {error && <p className="text-xs text-red-600">{error}</p>}
                <div className="flex gap-2">
                  <button onClick={add} disabled={busy || !amount.trim() || !!priceProblem(amount, tr)} className="h-9 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{tr("Сохранить")}</button>
                  <button onClick={() => setAdding(false)} className="h-9 rounded-xl border border-border px-4 text-sm font-semibold">{tr("Отмена")}</button>
                </div>
              </div>
            )}

            <ul className="mt-4 divide-y divide-border">
              {s.payments.length === 0 && <li className="py-3 text-sm text-muted-foreground">{tr("Оплат пока нет. Если клиент пришлёт чек Kaspi PDF-файлом в чат, он появится здесь сам.")}</li>}
              {s.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{p.kind === 'REFUND' ? tr("↩ Возврат") : tr("Оплата")} {p.amount > 0 ? kzt(p.amount) : tr("сумма не распознана")} · {tr(METHODS[p.method])}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(p.createdAt).toLocaleString(INTL_LOCALE[locale])}
                      {p.source === 'kaspi_receipt' ? tr(" · чек из чата{0}", p.receiptNo ? ` № ${p.receiptNo}` : '') : ''}
                      {p.check?.sellerBinMatch === false && !p.check.problems ? tr(" · ⚠ получатель в чеке не ваш БИН") : ''}
                      {p.note ? ` · ${p.note}` : ''}
                    </p>
                    {p.status === 'PENDING' && !!p.check?.problems?.length && (
                      <ul className="mt-1 space-y-0.5 text-xs text-amber-700">
                        {p.check.problems.map((x) => <li key={x}>⚠ {tr(x)}</li>)}
                      </ul>
                    )}
                  </div>
                  {p.status === 'PENDING' ? (
                    <>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">{tr("Ждёт проверки")}</span>
                      <button onClick={() => decide(p, 'CONFIRMED')} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"><Check className="size-3.5" />{tr("Подтвердить")}</button>
                      <button onClick={() => decide(p, 'REJECTED')} className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-red-600"><Ban className="size-3.5" />{tr("Отклонить")}</button>
                    </>
                  ) : (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${p.status === 'CONFIRMED' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-50 text-red-600'}`}>{p.status === 'CONFIRMED' ? tr("Подтверждена") : tr("Отклонена")}</span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
