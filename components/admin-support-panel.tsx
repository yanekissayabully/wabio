'use client'

import { useEffect, useRef, useState } from 'react'
import { Headset, Send } from 'lucide-react'

type ThreadSummary = { companyId: string; companyName: string; lastMessageAt: string; lastMessagePreview: string; unread: boolean }
type SupportMessage = { id: string; body: string; fromSupport: boolean; authorName: string; createdAt: string }

const LIST_POLL_MS = 20000
const THREAD_POLL_MS = 6000

// Инбокс техподдержки в /admin — список компаний, которые писали в
// SupportWidget (components/support-widget.tsx), и переписка с выбранной.
// Сознательно плоский список без канбана/папок — это не CRM клиента, это наша
// собственная очередь обращений, и она пока небольшая.
export function AdminSupportPanel() {
  const [threads, setThreads] = useState<ThreadSummary[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const selectedRef = useRef<string | null>(null)
  selectedRef.current = selected
  const scrollRef = useRef<HTMLDivElement>(null)

  async function fetchThreads() {
    if (document.hidden) return
    try {
      const res = await fetch('/api/support/admin')
      if (res.ok) setThreads((await res.json()).threads)
    } catch {
      // подхватим на следующем тике
    }
  }

  async function fetchThreadMessages(companyId: string) {
    if (document.hidden) return
    try {
      const res = await fetch(`/api/support/admin/${companyId}`)
      if (res.ok) {
        setMessages((await res.json()).messages)
        setThreads((prev) => prev.map((th) => (th.companyId === companyId ? { ...th, unread: false } : th)))
      }
    } catch {
      // подхватим на следующем тике
    }
  }

  useEffect(() => {
    fetchThreads()
    const interval = setInterval(fetchThreads, LIST_POLL_MS)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!selected) return
    fetchThreadMessages(selected)
    const interval = setInterval(() => fetchThreadMessages(selected), THREAD_POLL_MS)
    return () => clearInterval(interval)
  }, [selected])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  async function send() {
    if (!selected) return
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    const optimistic: SupportMessage = { id: `local-${Date.now()}`, body, fromSupport: true, authorName: 'Вы', createdAt: new Date().toISOString() }
    setMessages((prev) => [...prev, optimistic])
    setText('')
    try {
      const res = await fetch(`/api/support/admin/${selected}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }) })
      if (res.ok) {
        const data = await res.json()
        setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? data.message : m)))
        fetchThreads()
      }
    } catch {
      // сообщение останется оптимистичным до следующего успешного опроса
    } finally {
      setSending(false)
    }
  }

  const activeThread = threads.find((th) => th.companyId === selected)

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <Headset className="size-5 text-primary" />
        <h3 className="font-display text-lg font-semibold">Поддержка</h3>
      </div>

      {threads.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Пока никто не писал в поддержку.</p>
      ) : (
        <div className="grid grid-cols-1 gap-0 overflow-hidden rounded-2xl border border-border md:grid-cols-[260px_1fr]">
          <div className="max-h-[520px] overflow-y-auto border-border md:border-r">
            {threads.map((th) => (
              <button
                key={th.companyId}
                onClick={() => setSelected(th.companyId)}
                className={`flex w-full flex-col gap-0.5 border-b border-border px-4 py-3 text-left transition last:border-0 ${selected === th.companyId ? 'bg-primary/10' : 'hover:bg-muted'}`}
              >
                <span className="flex items-center gap-2">
                  {th.unread && <span className="size-2 shrink-0 rounded-full bg-primary" />}
                  <span className="truncate text-sm font-semibold">{th.companyName}</span>
                </span>
                <span className="truncate text-xs text-muted-foreground">{th.lastMessagePreview || '—'}</span>
              </button>
            ))}
          </div>

          <div className="flex min-h-[420px] flex-col">
            {!selected ? (
              <div className="grid flex-1 place-items-center p-8 text-center text-sm text-muted-foreground">Выберите компанию слева, чтобы открыть переписку</div>
            ) : (
              <>
                <div className="shrink-0 border-b border-border px-4 py-3">
                  <p className="text-sm font-semibold">{activeThread?.companyName}</p>
                </div>
                <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
                  {messages.map((m) => (
                    <div key={m.id} className={`flex flex-col ${m.fromSupport ? 'items-end' : 'items-start'}`}>
                      <span className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-6 ${m.fromSupport ? 'rounded-tr-sm bg-primary/15' : 'rounded-tl-sm bg-muted'}`}>{m.body}</span>
                      <span className="mt-1 px-1 text-[11px] text-muted-foreground">{m.authorName} · {new Date(m.createdAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  ))}
                </div>
                <div className="flex shrink-0 items-end gap-2 border-t border-border p-3">
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                    placeholder="Ответить компании…"
                    rows={1}
                    className="max-h-24 flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                  <button onClick={send} disabled={sending || !text.trim()} className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition active:scale-95 disabled:opacity-40">
                    <Send className="size-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
