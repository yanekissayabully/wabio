'use client'

import { useState } from 'react'
import { Wand2, Loader2, Check, AlertTriangle, ArrowRight } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Action =
  | { type: 'SEND_TEXT'; text: string }
  | { type: 'SEND_TEMPLATE'; templateId: string; label: string }
  | { type: 'ADD_TAG'; tagName: string }
  | { type: 'ASSIGN'; userId: string; label: string }
  | { type: 'CREATE_TASK'; title: string }
  | { type: 'MOVE_STAGE'; stageId: string; label: string }
type Rule = { name: string; triggerType: string; triggerConfig: Record<string, unknown>; actions: Action[]; explanation: string }
type Plan = { rules: Rule[]; warnings: string[] }

type Tr = (ru: string, ...args: unknown[]) => string
const makeText = (tr: Tr) => ({
  ...{
    title: tr("AI соберёт автоматизации"),
    subtitle: tr("Напишите словами, что должно происходить само. AI предложит правила, вы проверите тексты и включите."),
    placeholder: tr("Например: если клиент молчит сутки после нашего сообщения — поставь менеджеру задачу напомнить. Ночью и в выходные отвечай, что ответим утром. Когда клиент подписал договор — переведи сделку на «Оплата», а после оплаты — в «Производство»."),
    build: tr("Собрать правила"),
    building: tr("AI думает…"),
    enable: tr("Включить сразу (иначе правила создадутся выключенными — включите в списке ниже)"),
    apply: tr("Создать выбранные"),
    again: tr("Заново"),
    done: (n: number) => tr("Создано правил: {0}. Обновите страницу, чтобы увидеть их в списке.", n),
    nothing: tr("AI не нашёл, что можно автоматизировать в этом запросе. Попробуйте описать иначе."),
    failed: tr("Не получилось, попробуйте ещё раз"),
    trigger: (r: Rule) => {
      const c = r.triggerConfig as { keywords?: string[]; afterMinutes?: number; startMinute?: number; endMinute?: number }
      const dur = (m = 0) => (m % 1440 === 0 ? tr("{0} дн", m / 1440) : m % 60 === 0 ? tr("{0} ч", m / 60) : tr("{0} мин", m))
      const t = (m = 0) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
      switch (r.triggerType) {
        case 'KEYWORD': return tr("В сообщении есть: {0}", (c.keywords ?? []).join(', '))
        case 'NEW_CONTACT': return tr("Новый клиент написал впервые")
        case 'NO_REPLY_TIMEOUT': return tr("Менеджер не ответил {0}", dur(c.afterMinutes))
        case 'OUTSIDE_HOURS': return tr("Написали вне рабочего времени {0}–{1}", t(c.startMinute), t(c.endMinute))
        case 'CLIENT_SILENT': return tr("Клиент молчит {0} после нашего сообщения", dur(c.afterMinutes))
        case 'DOCUMENT_SIGNED': {
          const names: Record<string, string> = { QUOTE: tr("КП"), INVOICE: tr("счёт"), CONTRACT: tr("договор"), ACT: tr("акт") }
          const types = ((c as { docTypes?: string[] }).docTypes ?? []).map((d) => names[d] ?? d)
          return tr("Клиент подписал {0}", types.length ? types.join(', ') : tr('документ'))
        }
        case 'PAYMENT_RECEIVED': return tr("Получена оплата по сделке")
        case 'PAYMENT_FULL': return tr("Сделка оплачена полностью")
        default: return r.triggerType
      }
    },
    action: (a: Action) => {
      switch (a.type) {
        case 'SEND_TEXT': return tr("Написать клиенту: «{0}»", a.text)
        case 'SEND_TEMPLATE': return tr("Отправить шаблон «{0}»", a.label)
        case 'ADD_TAG': return tr("Поставить тег «{0}»", a.tagName)
        case 'ASSIGN': return tr("Назначить на {0}", a.label)
        case 'CREATE_TASK': return tr("Задача менеджеру: «{0}»", a.title)
        case 'MOVE_STAGE': return tr("Перевести сделку на этап «{0}»", a.label)
      }
    },
  },
})

export function AiAutomationWizard() {
  const { tr } = useLocale()
  // Интерфейс мастера на языке пользователя; сами правила и тексты клиентам AI пишет по-русски.
  const tx = makeText(tr)
  const [request, setRequest] = useState('')
  const [plan, setPlan] = useState<Plan | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [enable, setEnable] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  async function build() {
    setLoading(true)
    setError('')
    setDone('')
    try {
      const res = await fetch('/api/ai/automations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ request }) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setPlan(data.plan)
        setSelected(new Set(data.plan.rules.map((_: Rule, i: number) => i)))
      } else setError(data.message || tx.failed)
    } catch {
      setError(tx.failed)
    }
    setLoading(false)
  }

  async function apply() {
    if (!plan) return
    setLoading(true)
    setError('')
    try {
      const rules = plan.rules.filter((_, i) => selected.has(i))
      const res = await fetch('/api/ai/automations/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: { rules, warnings: [] }, enable }) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setDone(tx.done(data.created))
        setPlan(null)
      } else setError(data.message || tx.failed)
    } catch {
      setError(tx.failed)
    }
    setLoading(false)
  }

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Wand2 className="size-5 text-primary" />{tx.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{tx.subtitle}</p>

      {!plan && (
        <>
          <textarea value={request} onChange={(e) => setRequest(e.target.value.slice(0, 3000))} rows={4} placeholder={tx.placeholder}
            className="mt-4 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
          <button onClick={build} disabled={loading || request.trim().length < 10} className="mt-3 flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
            {loading ? tx.building : tx.build}
          </button>
        </>
      )}

      {done && <p className="mt-4 flex items-start gap-2 rounded-xl bg-primary/10 p-3 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{done}</p>}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {plan && (
        <div className="mt-4 flex flex-col gap-3">
          {plan.rules.length === 0 && <p className="text-sm text-muted-foreground">{tx.nothing}</p>}
          {plan.rules.map((r, i) => (
            <label key={i} className={`flex gap-3 rounded-2xl border p-4 ${selected.has(i) ? 'border-primary/40 bg-primary/5' : 'border-border opacity-60'}`}>
              <input type="checkbox" checked={selected.has(i)} onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n })} className="mt-1 size-4 shrink-0" />
              <div className="min-w-0 text-sm">
                <p className="font-semibold">{r.name}</p>
                {r.explanation && <p className="text-xs text-muted-foreground">{r.explanation}</p>}
                <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tx.trigger(r)}</p>
                <ul className="mt-1 space-y-1">
                  {r.actions.map((a, j) => <li key={j} className="flex gap-1.5"><ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" /><span className="break-words">{tx.action(a)}</span></li>)}
                </ul>
              </div>
            </label>
          ))}
          {plan.warnings.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {plan.warnings.map((w, i) => <li key={i} className="flex gap-1.5"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{w}</li>)}
            </ul>
          )}
          {plan.rules.length > 0 && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={enable} onChange={(e) => setEnable(e.target.checked)} className="mt-0.5 size-4" />
              {tx.enable}
            </label>
          )}
          <div className="flex flex-wrap gap-3">
            {plan.rules.length > 0 && (
              <button onClick={apply} disabled={loading || selected.size === 0} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                {loading && <Loader2 className="size-4 animate-spin" />}{tx.apply}
              </button>
            )}
            <button onClick={() => setPlan(null)} disabled={loading} className="h-10 rounded-xl border border-border px-4 text-sm font-semibold">{tx.again}</button>
          </div>
        </div>
      )}
    </div>
  )
}
