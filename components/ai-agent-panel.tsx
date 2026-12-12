'use client'

import { useEffect, useRef, useState } from 'react'
import { Bot, Plus, Trash2, Send, Loader2, RotateCcw, UserRound } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Interval = { days: number[]; from: string; to: string }
type Agent = {
  enabled: boolean
  name: string
  channels: string[]
  scheduleMode: 'always' | 'outside' | 'inside'
  intervals: Interval[]
  replyDelaySec: number
  instructions: string
  handoffKeywords: string[]
  handoffOnHot: boolean
  managerPauseHours: number
  handoffPauseHours: number
  maxRepliesPerChat: number
  shareAppLinks: boolean
}
type Msg = { from: 'client' | 'agent'; text: string; handoff?: string }

const DAYS = [1, 2, 3, 4, 5, 6, 0]
const DAY_LABEL = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const CHANNELS: [string, string][] = [['WHATSAPP', 'WhatsApp'], ['INSTAGRAM', 'Instagram'], ['TELEGRAM', 'Telegram']]
const MODES: [Agent['scheduleMode'], string, string][] = [
  ['always', 'Всегда', 'Отвечает на каждое сообщение, днём и ночью. Менеджер может забрать любой чат себе.'],
  ['outside', 'Только в нерабочее время', 'Укажите рабочие часы: в них отвечают менеджеры, а AI — вечером, ночью и в выходные.'],
  ['inside', 'По своему расписанию', 'Укажите часы, когда отвечает AI, например только по выходным или с 20:00 до 09:00.'],
]
const field = 'h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary'

// Настройки → AI-продавец: когда и где он отвечает, как продаёт, когда зовёт человека, и проверка в тестовом чате.
export function AiAgentPanel() {
  const { tr } = useLocale()
  const [agent, setAgent] = useState<Agent | null>(null)
  const [meta, setMeta] = useState<{ hasKnowledge: boolean; stats: { replies: number; chats: number }; publicApps: number } | null>(null)
  const [keywords, setKeywords] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [error, setError] = useState('')
  const [noKey, setNoKey] = useState(false)

  // Без ключа OpenAI продавец молча не ответит ни одному клиенту — предупреждаем прямо здесь.
  useEffect(() => {
    fetch('/api/ai/settings', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && !d.configured) setNoKey(true) }).catch(() => {})
  }, [])

  useEffect(() => {
    fetch('/api/ai/agent')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setAgent(d.agent)
        setKeywords(d.agent.handoffKeywords.join(', '))
        setMeta({ hasKnowledge: d.hasKnowledge, stats: d.stats, publicApps: d.publicApps })
      })
      .catch(() => null)
  }, [])

  if (!agent || !meta) return null
  const set = (patch: Partial<Agent>) => { setAgent({ ...agent, ...patch }); setStatus('idle') }
  const draft = (): Agent => ({ ...agent, handoffKeywords: keywords.split(',').map((w) => w.trim()).filter(Boolean) })

  async function save(next?: Partial<Agent>) {
    setStatus('saving')
    setError('')
    const body = { ...draft(), ...next }
    const res = await fetch('/api/ai/agent', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) {
      setAgent(d.agent)
      setStatus('saved')
    } else {
      setStatus('error')
      setError(tr(d.message) || tr("Не удалось сохранить"))
    }
  }

  const setInterval_ = (i: number, patch: Partial<Interval>) => set({ intervals: agent.intervals.map((iv, j) => (j === i ? { ...iv, ...patch } : iv)) })

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="rounded-[28px] border border-border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Bot className="size-5 text-primary" />{tr("AI-продавец")}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{tr("Сам отвечает клиентам в мессенджерах по знаниям компании, ведёт к записи или заказу и передаёт чат менеджеру, когда нужен человек.")}</p>
            {meta.stats.replies > 0 && <p className="mt-1 text-xs font-semibold text-primary">{tr("За 7 дней:")}{" "}{meta.stats.replies}{" "}{tr("ответов в")}{" "}{meta.stats.chats}{" "}{tr("чатах")}</p>}
          </div>
          <button
            onClick={() => save({ enabled: !agent.enabled })}
            className={`flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold ${agent.enabled ? 'bg-emerald-600 text-white' : 'border border-border'}`}
          >
            <span className={`size-2.5 rounded-full ${agent.enabled ? 'bg-white' : 'bg-muted-foreground'}`} />
            {agent.enabled ? tr("Включён") : tr("Выключен")}
          </button>
        </div>
        {noKey && (
          <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {tr("AI-продавец не сможет отвечать, пока не подключён ключ OpenAI компании.")}{" "}
            <a href="/inbox?tab=settings&section=ai" className="font-semibold underline">{tr("Подключить ключ")}</a>
          </p>
        )}

        {!meta.hasKnowledge && (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {tr("Заполните «Сведения о компании» в разделе")}{" "}<a href="/inbox?tab=settings&section=ai" className="font-semibold underline">{tr("AI-помощник")}</a>{tr(": услуги, цены, адрес, график, доставку. Без этого продавец не знает фактов и будет чаще звать менеджера.")}
          </p>
        )}

        <Section title={tr("Имя и каналы")}>
          <div className="flex flex-wrap gap-2">
            <input value={agent.name} onChange={(e) => set({ name: e.target.value.slice(0, 40) })} placeholder={tr("Имя продавца, например Айгерим (необязательно)")} className={`${field} min-w-0 flex-1`} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {CHANNELS.map(([key, label]) => {
              const on = agent.channels.includes(key)
              return (
                <button key={key} onClick={() => set({ channels: on ? agent.channels.filter((c) => c !== key) : [...agent.channels, key] })} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${on ? 'bg-ink text-ink-foreground' : 'border border-border text-muted-foreground'}`}>
                  {label}
                </button>
              )
            })}
          </div>
        </Section>

        <Section title={tr("Когда отвечает")}>
          <div className="flex flex-col gap-2">
            {MODES.map(([key, label, hint]) => (
              <label key={key} className={`flex cursor-pointer gap-3 rounded-2xl border p-3 ${agent.scheduleMode === key ? 'border-primary bg-primary/5' : 'border-border'}`}>
                <input type="radio" name="agent-mode" checked={agent.scheduleMode === key} onChange={() => set({ scheduleMode: key, intervals: agent.intervals.length ? agent.intervals : [{ days: [1, 2, 3, 4, 5], from: '09:00', to: '18:00' }] })} className="mt-1 size-4" />
                <span><span className="text-sm font-semibold">{tr(label)}</span><span className="block text-xs text-muted-foreground">{tr(hint)}</span></span>
              </label>
            ))}
          </div>
          {agent.scheduleMode !== 'always' && (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-xs font-semibold text-muted-foreground">{agent.scheduleMode === 'outside' ? tr("Рабочие часы менеджеров (в это время AI молчит)") : tr("Часы, когда отвечает AI")}</p>
              {agent.intervals.map((iv, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-2xl border border-border p-2.5">
                  <div className="flex w-full gap-1">
                    {DAYS.map((d) => {
                      const on = iv.days.includes(d)
                      return (
                        <button key={d} onClick={() => setInterval_(i, { days: on ? iv.days.filter((x) => x !== d) : [...iv.days, d] })} className={`size-8 rounded-lg text-xs font-semibold ${on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                          {tr(DAY_LABEL[d])}
                        </button>
                      )
                    })}
                  </div>
                  <input type="time" value={iv.from} onChange={(e) => setInterval_(i, { from: e.target.value })} className={`${field} w-28`} />
                  <span className="text-xs text-muted-foreground">—</span>
                  <input type="time" value={iv.to} onChange={(e) => setInterval_(i, { to: e.target.value })} className={`${field} w-28`} />
                  <button onClick={() => set({ intervals: agent.intervals.filter((_, j) => j !== i) })} className="ml-auto rounded-lg p-2 text-muted-foreground hover:bg-muted" title={tr("Удалить")}><Trash2 className="size-4" /></button>
                </div>
              ))}
              <button onClick={() => set({ intervals: [...agent.intervals, { days: [6, 0], from: '10:00', to: '16:00' }] })} className="flex w-fit items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"><Plus className="size-3.5" />{tr("Добавить интервал")}</button>
              <p className="text-[11px] text-muted-foreground">{tr("Интервал через полночь (например 20:00 — 09:00) тоже работает. Время — по часовому поясу компании.")}</p>
            </div>
          )}
          <label className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            {tr("Пауза перед ответом")}
            <input type="number" min={0} max={30} value={agent.replyDelaySec} onChange={(e) => set({ replyDelaySec: Number(e.target.value) })} className={`${field} w-20`} />
            {tr("сек")}
            <span className="w-full text-xs text-muted-foreground">{tr("Клиенты часто пишут несколькими сообщениями подряд — AI дождётся и ответит на всё сразу.")}</span>
          </label>
        </Section>

        <Section title={tr("Как продаёт")}>
          <textarea
            value={agent.instructions}
            onChange={(e) => set({ instructions: e.target.value.slice(0, 4000) })}
            rows={6}
            placeholder={tr("Правила своими словами. Например:\n— Сначала узнай, для чего нужна мебель и какие размеры.\n— Всегда предлагай бесплатный замер.\n— Скидок не обещай, максимум — бесплатная доставка от 200 000 ₸.\n— В конце спроси удобное время для звонка.")}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary"
          />
          <p className="mt-1 text-xs text-muted-foreground">{tr("Факты (цены, адрес, график) AI берёт из «Сведений о компании» и быстрых ответов. Здесь — как вести разговор.")}</p>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={agent.shareAppLinks} onChange={(e) => set({ shareAppLinks: e.target.checked })} className="mt-0.5 size-4" />
            <span>{tr("Давать ссылки на ваши приложения для клиентов (онлайн-запись, каталог)")}{meta.publicApps ? tr(" — сейчас опубликовано: {0}", meta.publicApps) : tr(" — пока не опубликовано ни одного (вкладка «Приложения»)")}</span>
          </label>
        </Section>

        <Section title={tr("Когда звать менеджера")}>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={agent.handoffOnHot} onChange={(e) => set({ handoffOnHot: e.target.checked })} className="mt-0.5 size-4" />
            <span>{tr("Передавать «горячего» клиента: готов купить, спрашивает про оплату, оставляет адрес")}</span>
          </label>
          <p className="mt-3 text-sm">{tr("Слова, после которых сразу зовём человека")}</p>
          <input value={keywords} onChange={(e) => { setKeywords(e.target.value); setStatus('idle') }} placeholder={tr("менеджер, оператор, жалоба")} className={`${field} mt-1 w-full`} />
          <p className="mt-1 text-xs text-muted-foreground">{tr("Через запятую. Ещё AI сам зовёт менеджера при жалобе, споре о деньгах и если не знает ответа.")}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <NumberField label={tr("После передачи AI молчит, ч")} value={agent.handoffPauseHours} min={1} max={720} onChange={(v) => set({ handoffPauseHours: v })} />
            <NumberField label={tr("Менеджер написал — AI молчит, ч")} value={agent.managerPauseHours} min={0} max={168} onChange={(v) => set({ managerPauseHours: v })} />
            <NumberField label={tr("Не больше ответов в чат за сутки")} value={agent.maxRepliesPerChat} min={1} max={200} onChange={(v) => set({ maxRepliesPerChat: v })} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{tr("При передаче менеджер получает задачу и уведомление, в сделке остаётся заметка с причиной. В любом чате AI можно поставить на паузу кнопкой над перепиской.")}</p>
        </Section>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button onClick={() => save()} disabled={status === 'saving'} className="h-10 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {status === 'saving' ? tr("Сохраняю…") : status === 'saved' ? tr("Сохранено") : tr("Сохранить")}
          </button>
        </div>
      </div>

      <TestChat draft={draft} name={agent.name} />
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 border-t border-border pt-5">
      <p className="mb-3 text-sm font-semibold">{title}</p>
      {children}
    </div>
  )
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="text-xs text-muted-foreground">
      {label}
      <input type="number" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className={`${field} mt-1 w-full text-foreground`} />
    </label>
  )
}

// Тестовый чат: пишем как клиент, AI отвечает с настройками из формы (даже несохранёнными). Клиентам ничего не уходит.
function TestChat({ draft, name }: { draft: () => Agent; name: string }) {
  const { tr } = useLocale()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs, busy])

  async function send() {
    const t = text.trim()
    if (!t || busy) return
    const next: Msg[] = [...msgs, { from: 'client', text: t }]
    setMsgs(next)
    setText('')
    setBusy(true)
    setError('')
    const res = await fetch('/api/ai/agent/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conversation: next.map(({ from, text }) => ({ from, text })), draft: draft() }) }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) setMsgs([...next, { from: 'agent', text: d.reply || tr("(AI решил не отвечать)"), handoff: d.handoff ? d.handoffReason || tr("нужен менеджер") : undefined }])
    else setError(tr(d.message) || tr("Не получилось, попробуйте ещё раз"))
    setBusy(false)
  }

  return (
    <div className="flex h-[640px] flex-col rounded-[28px] border border-border bg-card p-4 xl:sticky xl:top-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{tr("Проверить на себе")}</p>
          <p className="text-xs text-muted-foreground">{tr("Пишите как клиент — клиентам ничего не отправляется")}</p>
        </div>
        {msgs.length > 0 && <button onClick={() => { setMsgs([]); setError('') }} className="rounded-full p-2 text-muted-foreground hover:bg-muted" title={tr("Начать заново")}><RotateCcw className="size-4" /></button>}
      </div>
      <div className="mt-3 flex-1 space-y-2 overflow-y-auto rounded-2xl bg-muted/40 p-3">
        {msgs.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">{tr("Например: «Здравствуйте, сколько стоит шкаф-купе 2 метра?»")}</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.from === 'client' ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.from === 'client' ? 'rounded-tl-sm bg-card' : 'rounded-tr-sm bg-primary/15'}`}>
              {m.from === 'agent' && <p className="mb-0.5 text-[10px] font-semibold text-primary">🤖 {name || tr("AI-продавец")}</p>}
              {m.from === 'client' && <p className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold text-muted-foreground"><UserRound className="size-3" />{tr("Клиент")}</p>}
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.handoff && <p className="mt-1.5 rounded-lg bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900">{tr("→ Передал менеджеру:")}{" "}{m.handoff}</p>}
            </div>
          </div>
        ))}
        {busy && <div className="flex justify-end"><Loader2 className="size-4 animate-spin text-primary" /></div>}
        <div ref={end} />
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      <div className="mt-3 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send() }} placeholder={tr("Сообщение от клиента")} className={`${field} min-w-0 flex-1`} />
        <button onClick={send} disabled={busy || !text.trim()} className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50"><Send className="size-4" /></button>
      </div>
    </div>
  )
}
