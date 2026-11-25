'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MessageCircle, UserPlus, ListTodo, AlarmClock, X } from 'lucide-react'
import { SELF_ACTION_EVENT, markLiveUpdate } from '@/lib/notify-bus'
import { useLocale } from '@/lib/i18n/context'

type Toast = {
  id: string
  kind: 'message' | 'deal' | 'task' | 'sla'
  title: string
  body: string
}

const POLL_MS = 5000

// Опрашивает /api/notifications/poll и показывает всплывающие уведомления
// со звуком: новое сообщение от клиента, новая заявка назначена, новая
// задача назначена. Смонтирован один раз в InboxTabs — переживает
// переключение вкладок Чаты/Сделки/Настройки.
export function NotificationCenter() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const sinceRef = useRef<string>(new Date().toISOString())
  const audioCtxRef = useRef<AudioContext | null>(null)
  const { t } = useLocale()
  const router = useRouter()

  function playChime(kind: Toast['kind']) {
    try {
      if (!audioCtxRef.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        audioCtxRef.current = new Ctx()
      }
      const ctx = audioCtxRef.current
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      const freqs = kind === 'message' ? [880] : kind === 'sla' ? [520, 520] : [660, 880]
      let t = ctx.currentTime
      for (const f of freqs) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = f
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(t)
        osc.stop(t + 0.24)
        t += 0.14
      }
    } catch {
      // звук не критичен — если WebAudio недоступен, просто показываем тост
    }
  }

  function pushToast(toast: Toast) {
    setToasts((prev) => [...prev.slice(-4), toast])
    playChime(toast.kind)
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== toast.id)), 7000)
  }

  useEffect(() => {
    let cancelled = false

    function bumpBaseline() {
      sinceRef.current = new Date().toISOString()
    }
    // Перерисовка инбокса с сервера — не чаще раза в 10 с при новых сообщениях и раз в 30 с при прочих изменениях:
    // при сотнях сообщений в час каждый опрос (5 с) вызывал полную перезагрузку данных — отсюда лаги.
    let lastRefresh = 0
    let pendingTimer: ReturnType<typeof setTimeout> | null = null
    function scheduleRefresh(minGap: number) {
      const wait = Math.max(0, lastRefresh + minGap - Date.now())
      if (wait === 0) {
        lastRefresh = Date.now()
        router.refresh()
        markLiveUpdate()
        return
      }
      if (pendingTimer) return
      pendingTimer = setTimeout(() => {
        pendingTimer = null
        if (cancelled) return
        lastRefresh = Date.now()
        router.refresh()
        markLiveUpdate()
      }, wait)
    }
    window.addEventListener(SELF_ACTION_EVENT, bumpBaseline)

    async function poll() {
      // Скрытая вкладка не опрашивает: незачем нагружать базу ради экрана, который никто не видит.
      if (document.hidden) return
      try {
        const res = await fetch(`/api/notifications/poll?since=${encodeURIComponent(sinceRef.current)}`)
        if (res.ok && !cancelled) {
          const data = await res.json()
          for (const m of data.messages) {
            pushToast({ id: `msg-${m.id}`, kind: 'message', title: m.contactName, body: m.preview || t('notify.newMessage') })
          }
          for (const d of data.assignedDeals) {
            pushToast({ id: `deal-${d.id}`, kind: 'deal', title: t('notify.dealAssignedTitle'), body: `${d.title} · ${d.contactName}` })
          }
          for (const task of data.assignedTasks) {
            pushToast({ id: `task-${task.id}`, kind: 'task', title: t('notify.taskAssignedTitle'), body: `${task.title} · ${t('notify.taskAssignedFrom', { name: task.createdByName })}` })
          }
          for (const s of data.slaAlerts) {
            pushToast({ id: `sla-${s.id}-${data.now}`, kind: 'sla', title: t('notify.clientWaiting'), body: `${s.contactName} · ${s.title}` })
          }
          // Автообновление без ручной перезагрузки страницы: если с прошлого
          // опроса реально что-то поменялось — новое сообщение, назначенная
          // сделка/задача, SLA-алерт, или вообще что угодно ещё (см.
          // hasOtherChanges — читает журнал действий, ActivityLog) —
          // router.refresh() подтягивает свежие серверные данные (список
          // чатов, доску сделок и т.д.), без сброса локального состояния
          // открытых client-компонентов. Дёргаем только когда есть реальные
          // изменения — не на каждый тик, чтобы не мигать зря.
          if (data.messages.length || data.assignedDeals.length || data.assignedTasks.length || data.slaAlerts.length) scheduleRefresh(10_000)
          else if (data.hasOtherChanges) scheduleRefresh(30_000)
          sinceRef.current = data.now
        }
      } catch {
        // сеть моргнула — попробуем на следующем тике
      }
    }

    const interval = setInterval(poll, POLL_MS)
    // Вернулись на вкладку — сразу подтягиваем накопившееся, не ждём следующего тика.
    const onVisible = () => { if (!document.hidden) poll() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { cancelled = true; clearInterval(interval); if (pendingTimer) clearTimeout(pendingTimer); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener(SELF_ACTION_EVENT, bumpBaseline) }
  }, [t, router])

  if (toasts.length === 0) return null

  return (
    <div className="fixed inset-x-3 bottom-3 z-[60] flex flex-col gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-80">
      {toasts.map((t) => (
        <div key={t.id} className={`flex items-start gap-3 rounded-2xl border p-3.5 shadow-xl ${t.kind === 'sla' ? 'border-red-300 bg-red-50' : 'border-border bg-card'}`}>
          <div className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${t.kind === 'sla' ? 'bg-red-100 text-red-600' : 'bg-primary/15 text-primary'}`}>
            {t.kind === 'message' ? <MessageCircle className="size-4" /> : t.kind === 'deal' ? <UserPlus className="size-4" /> : t.kind === 'sla' ? <AlarmClock className="size-4" /> : <ListTodo className="size-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{t.title}</p>
            <p className="truncate text-xs text-muted-foreground">{t.body}</p>
          </div>
          <button onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} className="shrink-0 text-muted-foreground transition hover:text-foreground">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}
