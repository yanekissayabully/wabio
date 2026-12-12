'use client'

import { useEffect, useState } from 'react'
import { FileSignature } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Req = { legalName: string; bin: string; address: string; bankName: string; iik: string; bik: string; kbe: string; director: string; directorTitle: string; phone: string; email: string; vatPayer: boolean; vatRate: number; contractTerms: string; kaspiPayLink: string }
const EMPTY: Req = { legalName: '', bin: '', address: '', bankName: '', iik: '', bik: '', kbe: '17', director: '', directorTitle: 'Директор', phone: '', email: '', vatPayer: false, vatRate: 16, contractTerms: '', kaspiPayLink: '' }

const FIELDS: [keyof Req, string, string][] = [
  ['legalName', 'Название', 'ТОО «Ромашка» или ИП Иванов И.И.'],
  ['bin', 'БИН / ИИН', '12 цифр'],
  ['address', 'Юридический адрес', ''],
  ['bankName', 'Банк', 'АО «Kaspi Bank»'],
  ['iik', 'ИИК (IBAN)', 'KZ…'],
  ['bik', 'БИК', ''],
  ['kbe', 'Кбе', '17'],
  ['director', 'Кто подписывает (ФИО)', ''],
  ['directorTitle', 'Должность', 'Директор'],
  ['phone', 'Телефон', ''],
  ['email', 'Email', ''],
  ['kaspiPayLink', 'Ссылка на оплату Kaspi (кнопка на странице счёта)', 'https://pay.kaspi.kz/pay/…'],
]

// Реквизиты компании для шапки и подписей документов, плюс условия договора.
export function RequisitesPanel() {
  const { tr } = useLocale()
  const [req, setReq] = useState<Req>(EMPTY)
  const [defaultTerms, setDefaultTerms] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error' | 'bad_bin'>('idle')

  useEffect(() => {
    fetch('/api/company/requisites').then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d) return
      setDefaultTerms(d.defaultContractTerms)
      if (d.requisites) setReq({ ...EMPTY, ...d.requisites })
    }).catch(() => null)
  }, [])

  const set = <K extends keyof Req>(k: K, v: Req[K]) => { setReq((r) => ({ ...r, [k]: v })); setStatus('idle') }
  async function save() {
    setStatus('saving')
    const res = await fetch('/api/company/requisites', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) }).catch(() => null)
    const err = res && !res.ok ? await res.json().catch(() => null) : null
    setStatus(res?.ok ? 'saved' : err?.error === 'bad_bin' ? 'bad_bin' : 'error')
  }
  const binDigits = req.bin.replace(/\D/g, '')

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><FileSignature className="size-5 text-primary" />{tr("Реквизиты для документов")}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{tr("Попадают в шапку КП, счетов, договоров и актов. Уже выданные документы не меняются.")}</p>
      {binDigits.length !== 12 && (
        <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">{tr("Укажите БИН / ИИН: по нему Wabio проверяет, что деньги по чеку Kaspi пришли вам. Без него оплаты из чеков ждут подтверждения менеджера.")}</p>
      )}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {FIELDS.map(([k, label, ph]) => (
          <label key={k} className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            {tr(label)}
            <input value={String(req[k])} onChange={(e) => set(k, e.target.value as never)} placeholder={tr(ph)} className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground outline-none focus:border-primary" />
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={req.vatPayer} onChange={(e) => set('vatPayer', e.target.checked)} className="size-4" />{tr("Плательщик НДС")}</label>
        {req.vatPayer && (
          <label className="flex items-center gap-2">{tr("ставка")}
            <input type="number" min={0} max={30} value={req.vatRate} onChange={(e) => set('vatRate', Number(e.target.value))} className="h-9 w-16 rounded-lg border border-border bg-background px-2" />%
          </label>
        )}
      </div>
      <p className="mt-5 text-sm font-medium">{tr("Условия договора")}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{tr("Если оставить пустым — используется стандартный каркас. Проверьте условия с юристом.")}</p>
      <textarea value={req.contractTerms} onChange={(e) => set('contractTerms', e.target.value)} rows={8} placeholder={defaultTerms}
        className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary" />
      <div className="mt-3 flex items-center gap-3">
        <button onClick={save} disabled={status === 'saving'} className="h-10 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{status === 'saved' ? tr("Сохранено") : tr("Сохранить")}</button>
        {status === 'error' && <span className="text-xs text-red-600">{tr("Не удалось сохранить")}</span>}
        {status === 'bad_bin' && <span className="text-xs text-red-600">{tr("БИН / ИИН — это 12 цифр")}</span>}
      </div>
    </div>
  )
}
