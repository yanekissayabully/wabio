'use client'

import { useEffect, useRef, useState } from 'react'
import { Headset, Send, X } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type SupportMessage = { id: string; body: string; fromSupport: boolean; authorName: string; createdAt: string }

// Открытый чат поддержки — раз в 6 с; свёрнутый (только счётчик непрочитанных) — раз в минуту, и не из скрытой вкладки:
// раньше каждая вкладка кабинета весь день дёргала сервер каждые 20 с.
const POLL_OPEN_MS = 6000
const POLL_IDLE_MS = 60000

// Виджет техподдержки Wabio — отдельный канал от "Диалогов" (переписка
// клиента С ЕГО КЛИЕНТАМИ в WhatsApp). Здесь клиент пишет напрямую нашей
// команде. Первая версия была плавающей кнопкой в углу экрана — но раскладка
// /inbox full-bleed (h-dvh, без свободных краёв: слева рельс папок, справа
// композер/сворачиваемая полоска задач, снизу мобильная навигация), и
// фиксированная кнопка в любом углу на что-то да накладывалась (поймал на
// скриншоте — легла поверх кнопки "Папка" и списка чатов). Поэтому кнопка
// теперь обычная инлайновая иконка в шапке (см. InboxTabs — desktop-хедер и
// мобильный InboxHeader, оба общие для всех вкладок), а не floating bubble;
// сама панель переписки — fixed-оверлей, но появляется только пока открыта,
// как любая модалка/дропдаун, а не постоянно.
export function SupportWidget() {
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [unread, setUnread] = useState(0)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const openRef = useRef(open)
  openRef.current = open

  async function fetchMessages(markRead: boolean) {
    if (document.hidden) return
    try {
      const res = await fetch('/api/support')
      if (!res.ok) return
      const data = await res.json()
      setMessages(data.messages)
      setUnread(markRead ? 0 : data.unread)
      if (markRead) fetch('/api/support/read', { method: 'POST' }).catch(() => {})
    } catch {
      // сеть моргнула — подхватим на следующем тике поллинга
    }
  }

  useEffect(() => {
    if (!open) fetchMessages(false)
    const interval = setInterval(() => fetchMessages(openRef.current), open ? POLL_OPEN_MS : POLL_IDLE_MS)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (open) fetchMessages(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open])

  async function send() {
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    setError(null)
    // Оптимистично добавляем сразу — переписка с живыми людьми, не ботом,
    // ответ не мгновенный, и заставлять ждать даже своё же сообщение не стоит.
    const optimistic: SupportMessage = { id: `local-${Date.now()}`, body, fromSupport: false, authorName: t('support.you'), createdAt: new Date().toISOString() }
    setMessages((prev) => [...prev, optimistic])
    setText('')
    try {
      const res = await fetch('/api/support', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }) })
      if (!res.ok) throw new Error()
      const data = await res.json()
      setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? data.message : m)))
    } catch {
      setError(t('support.sendError'))
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        title={t('support.title')}
        className="relative grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        <Headset className="size-[18px]" />
        {unread > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-red-500" />}
      </button>

      {open && (
        <div className="fixed inset-x-3 bottom-3 z-50 flex h-[min(560px,70vh)] flex-col overflow-hidden rounded-[24px] border border-border bg-card shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[360px]">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-primary/10 px-4 py-3.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{t('support.title')}</p>
              <p className="truncate text-xs text-muted-foreground">{t('support.subtitle')}</p>
            </div>
            <button onClick={() => setOpen(false)} className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-background hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && <p className="mt-2 text-sm leading-6 text-muted-foreground">{t('support.emptyState')}</p>}
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.fromSupport ? 'items-start' : 'items-end'}`}>
                <span className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-6 ${m.fromSupport ? 'rounded-tl-sm bg-muted' : 'rounded-tr-sm bg-primary/15'}`}>{m.body}</span>
                <span className="mt-1 px-1 text-[11px] text-muted-foreground">{m.fromSupport ? t('support.team') : t('support.you')} · {new Date(m.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
          </div>

          {error && <p className="shrink-0 px-4 pb-1 text-xs text-red-600">{error}</p>}
          <div className="flex shrink-0 items-end gap-2 border-t border-border p-3">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
              placeholder={t('support.placeholder')}
              rows={1}
              className="max-h-24 flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
            <button
              onClick={send}
              disabled={sending || !text.trim()}
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition active:scale-95 disabled:opacity-40"
            >
              <Send className="size-4" />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
