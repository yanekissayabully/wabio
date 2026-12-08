'use client'

import { useEffect, useState } from 'react'
import { Sparkles, X, Loader2, FileAudio, Bot } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

// AI в чате: сводка переписки, черновик ответа и расшифровка голосовых (запросы — /api/ai/*, логика — lib/ai.ts).
const TEXT = {
  ru: {
    summary: 'AI-сводка',
    summaryTitle: 'Сводка переписки',
    refresh: 'Обновить',
    draft: 'Предложить ответ',
    transcribe: 'Расшифровать',
    transcribing: 'Расшифровываю…',
    failed: 'Не получилось, попробуйте ещё раз',
  },
  kk: {
    summary: 'AI-түйіндеме',
    summaryTitle: 'Хат алмасу түйіндемесі',
    refresh: 'Жаңарту',
    draft: 'Жауап ұсыну',
    transcribe: 'Мәтінге айналдыру',
    transcribing: 'Мәтінге айналдырып жатыр…',
    failed: 'Болмады, қайталап көріңіз',
  },
  en: {
    summary: 'AI summary',
    summaryTitle: 'Conversation summary',
    refresh: 'Refresh',
    draft: 'Suggest a reply',
    transcribe: 'Transcribe',
    transcribing: 'Transcribing…',
    failed: 'Something went wrong. Try again',
  },
}

// Готов ли AI у компании (включён и есть ключ). Спрашиваем сервер один раз на загрузку страницы — общий промис
// на все кнопки; пока ответа нет или AI не готов, кнопки не показываем.
let readyPromise: Promise<boolean> | null = null
function useAiReady() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    readyPromise ??= fetch('/api/ai/status').then((r) => (r.ok ? r.json() : { ready: false })).then((d) => !!d.ready).catch(() => false)
    let alive = true
    readyPromise.then((v) => alive && setReady(v))
    return () => {
      alive = false
    }
  }, [])
  return ready
}

function useText() {
  const { locale } = useLocale()
  return TEXT[locale]
}

async function post(url: string, body: unknown): Promise<{ ok: true; data: Record<string, string> } | { ok: false; message: string }> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json().catch(() => ({}))
    return res.ok ? { ok: true, data } : { ok: false, message: data.message || '' }
  } catch {
    return { ok: false, message: '' }
  }
}

// Кнопка над перепиской и панель со сводкой: что хочет клиент, на чём остановились, следующий шаг, риски.
export function AiSummaryBar({ contactId }: { contactId: string }) {
  const tx = useText()
  const ready = useAiReady()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [summary, setSummary] = useState('')
  const [error, setError] = useState('')

  // Новый чат — новая сводка.
  useEffect(() => {
    setOpen(false)
    setSummary('')
    setError('')
  }, [contactId])

  async function load() {
    setOpen(true)
    setLoading(true)
    setError('')
    const r = await post('/api/ai/summary', { contactId })
    if (r.ok) setSummary(r.data.summary)
    else setError(r.message || tx.failed)
    setLoading(false)
  }

  if (!ready) return null
  if (!open) {
    return (
      <div className="flex justify-center">
        <button onClick={load} className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground">
          <Sparkles className="size-3.5 text-primary" />
          {tx.summary}
        </button>
      </div>
    )
  }
  return (
    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3 text-sm">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-primary"><Sparkles className="size-3.5" />{tx.summaryTitle}</p>
        <div className="flex items-center gap-1">
          {!loading && <button onClick={load} className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-muted-foreground hover:bg-muted">{tx.refresh}</button>}
          <button onClick={() => setOpen(false)} className="rounded-full p-1 text-muted-foreground hover:bg-muted"><X className="size-3.5" /></button>
        </div>
      </div>
      {/* Закреплена вверху чата — ограничиваем высоту, чтобы не закрывала переписку. */}
      {loading ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : error ? <p className="text-xs text-red-600">{error}</p> : <p className="max-h-[30vh] overflow-y-auto whitespace-pre-wrap leading-6">{summary}</p>}
    </div>
  )
}

// Кнопка в композере: AI пишет черновик в поле ввода, сотрудник правит и отправляет сам.
export function AiDraftButton({ contactId, onDraft, onError, disabled }: { contactId: string; onDraft: (text: string) => void; onError: (message: string) => void; disabled?: boolean }) {
  const tx = useText()
  const ready = useAiReady()
  const [loading, setLoading] = useState(false)
  async function run() {
    setLoading(true)
    const r = await post('/api/ai/draft', { contactId })
    if (r.ok) onDraft(r.data.text)
    else onError(r.message || tx.failed)
    setLoading(false)
  }
  if (!ready) return null
  return (
    <button onClick={run} disabled={disabled || loading} title={tx.draft} className="grid size-11 shrink-0 place-items-center rounded-xl border border-border text-primary transition hover:bg-primary/10 disabled:opacity-50">
      {loading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
    </button>
  )
}

// Под голосовым: готовая расшифровка или кнопка «Расшифровать».
export function VoiceTranscript({ messageId, transcript }: { messageId: string; transcript?: string | null }) {
  const tx = useText()
  const ready = useAiReady()
  const [text, setText] = useState(transcript ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => setText(transcript ?? ''), [transcript])

  if (text) return <p className="mt-1.5 whitespace-pre-wrap break-words border-l-2 border-primary/40 pl-2 text-xs italic text-muted-foreground">{text}</p>
  async function run() {
    setLoading(true)
    setError('')
    const r = await post('/api/ai/transcribe', { messageId })
    if (r.ok) setText(r.data.text)
    else setError(r.message || tx.failed)
    setLoading(false)
  }
  if (!ready) return null
  return (
    <div className="mt-1">
      <button onClick={run} disabled={loading} className="flex items-center gap-1 text-[11px] font-semibold text-primary disabled:opacity-60">
        {loading ? <Loader2 className="size-3 animate-spin" /> : <FileAudio className="size-3" />}
        {loading ? tx.transcribing : tx.transcribe}
      </button>
      {error && <p className="mt-0.5 text-[11px] text-red-600">{error}</p>}
    </div>
  )
}

// Полоса над перепиской, когда включён AI-продавец: отвечает ли он в этом чате, и кнопка забрать чат себе / вернуть AI.
export function AiAgentBar({ contactId }: { contactId: string }) {
  const { locale } = useLocale()
  const L = <T,>(v: { ru: T; kk: T; en: T }) => v[locale]
  const [st, setSt] = useState<{ agentEnabled: boolean; paused: boolean; pausedUntil: string | null } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setSt(null)
    fetch(`/api/ai/agent/chat?contactId=${contactId}`).then((r) => (r.ok ? r.json() : null)).then(setSt).catch(() => null)
  }, [contactId])

  async function toggle(paused: boolean) {
    setBusy(true)
    const r = await fetch('/api/ai/agent/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contactId, paused }) }).catch(() => null)
    if (r?.ok) setSt(await r.json())
    setBusy(false)
  }

  if (!st?.agentEnabled) return null
  const until = st.pausedUntil ? new Date(st.pausedUntil).toLocaleString(INTL_LOCALE[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null
  return (
    <div className={`mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-full px-3 py-1.5 text-xs ${st.paused ? 'bg-muted text-muted-foreground' : 'bg-emerald-50 text-emerald-800'}`}>
      <Bot className="size-3.5" />
      {st.paused
        ? until ? L({ kk: `AI-сатушы ${until} дейін үнсіз`, ru: `AI-продавец молчит до ${until}`, en: `AI seller paused until ${until}` }) : L({ kk: 'AI-сатушы бұл чатта өшірулі', ru: 'AI-продавец выключен в этом чате', en: 'AI seller is off in this chat' })
        : L({ kk: 'Бұл чатқа AI-сатушы жауап береді', ru: 'В этом чате отвечает AI-продавец', en: 'The AI seller is replying in this chat' })}
      <button onClick={() => toggle(!st.paused)} disabled={busy} className="font-semibold underline disabled:opacity-50">
        {st.paused ? L({ kk: 'AI қосу', ru: 'Вернуть AI', en: 'Hand back to AI' }) : L({ kk: 'Чатты өзіме алу', ru: 'Забрать чат себе', en: 'Take over this chat' })}
      </button>
    </div>
  )
}
