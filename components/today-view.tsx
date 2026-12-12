'use client'

import { useEffect, useState } from 'react'
import { MessageCircleWarning, BellRing, ListTodo, Hourglass, RefreshCw, ChevronRight, PartyPopper, Wallet } from 'lucide-react'
import { TaskEditor } from '@/components/task-editor'
import { markSelfAction } from '@/lib/notify-bus'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'
import { OnboardingChecklist } from '@/components/onboarding-checklist'

type Item = { kind: 'waiting' | 'followUp' | 'task' | 'stuck' | 'payment'; contactId: string | null; dealId: string | null; title: string; detail: string; since: string; assigneeName: string | null; taskId?: string }
type Data = { waiting: Item[]; followUp: Item[]; tasks: Item[]; stuck: Item[]; payments: Item[]; counts: Record<'waiting' | 'followUp' | 'tasks' | 'stuck' | 'payments', number> }

const TEXT = {
  ru: {
    title: 'Кому написать сегодня',
    subtitle: 'Собрано по переписке и сделкам: кто ждёт ответа, кому пора напомнить, что не двигается.',
    refresh: 'Обновить',
    waiting: 'Ждут ответа',
    waitingHint: 'Клиент написал последним',
    followUp: 'Напомнить о себе',
    followUpHint: 'Мы написали, клиент молчит 2+ дня',
    tasks: 'Задачи на сегодня',
    tasksHint: 'Срок сегодня или уже прошёл',
    stuck: 'Сделки стоят',
    stuckHint: 'Не двигались по этапам 7+ дней',
    payments: 'Подтвердить оплату',
    paymentsHint: 'Клиент прислал чек Kaspi — проверьте в «Оплата»',
    empty: 'Всё сделано — никто не ждёт',
    more: (n: number) => `и ещё ${n}`,
    ago: (s: string) => s,
    overdue: (s: string) => `просрочено на ${s}`,
    markDone: 'Отметить выполненной',
    dueAt: (s: string) => `до ${s}`,
  },
  kk: {
    title: 'Бүгін кімге жазу керек',
    subtitle: 'Хат алмасу мен мәмілелер бойынша жиналды: кім жауап күтеді, кімге еске салу керек, не қозғалмай тұр.',
    refresh: 'Жаңарту',
    waiting: 'Жауап күтуде',
    waitingHint: 'Соңғы болып клиент жазды',
    followUp: 'Еске салу',
    followUpHint: 'Біз жаздық, клиент 2+ күн үнсіз',
    tasks: 'Бүгінгі тапсырмалар',
    tasksHint: 'Мерзімі бүгін немесе өтіп кеткен',
    stuck: 'Мәмілелер тұрып қалды',
    stuckHint: '7+ күн кезеңдер бойынша қозғалмады',
    payments: 'Төлемді растау',
    paymentsHint: 'Клиент Kaspi чегін жіберді — «Төлем» бөлімінде тексеріңіз',
    empty: 'Бәрі орындалды — ешкім күтпейді',
    more: (n: number) => `тағы ${n}`,
    ago: (s: string) => s,
    overdue: (s: string) => `${s} кешікті`,
    markDone: 'Орындалды деп белгілеу',
    dueAt: (s: string) => `${s} дейін`,
  },
  en: {
    title: 'Who to message today',
    subtitle: 'Based on conversations and deals: who’s waiting for a reply, who needs a follow-up, and what’s stalled.',
    refresh: 'Refresh',
    waiting: 'Waiting for a reply',
    waitingHint: 'Customer sent the last message',
    followUp: 'Follow up',
    followUpHint: 'We messaged the customer, but they haven’t replied in 2+ days',
    tasks: 'Tasks due today',
    tasksHint: 'Due today or overdue',
    stuck: 'Stalled deals',
    stuckHint: 'No stage changes in 7+ days',
    payments: 'Confirm payment',
    paymentsHint: 'Customer sent a Kaspi receipt — check “Payment”',
    empty: 'All done — no one’s waiting',
    more: (n: number) => `and ${n} more`,
    ago: (s: string) => s,
    overdue: (s: string) => `${s} overdue`,
    markDone: 'Mark as done',
    dueAt: (s: string) => `by ${s}`,
  },
}

// «5 мин», «3 ч», «2 дн» — сколько прошло с момента since.
function elapsed(iso: string, locale: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  const u = locale === 'kk' ? ['мин', 'сағ', 'күн'] : locale === 'en' ? ['min', 'h', 'd'] : ['мин', 'ч', 'дн']
  if (min < 60) return `${min} ${u[0]}`
  const h = Math.round(min / 60)
  if (h < 48) return `${h} ${u[1]}`
  return `${Math.round(h / 24)} ${u[2]}`
}

export function TodayView({ onOpenChat }: { onOpenChat: (contactId: string) => void }) {
  const { locale } = useLocale()
  const tx = TEXT[locale]
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(false)

  async function load() {
    setLoading(true)
    const d = await fetch('/api/today').then((r) => (r.ok ? r.json() : null)).catch(() => null)
    if (d) setData(d)
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  // Задачу можно закрыть прямо отсюда; если для неё нужен результат — открываем редактор задачи.
  const [editingTask, setEditingTask] = useState<string | null>(null)
  async function completeTask(id: string) {
    const res = await fetch(`/api/tasks/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ done: true }) }).catch(() => null)
    if (!res) return
    if (!res.ok) { const j = await res.json().catch(() => null); if (j?.error === 'result_required') setEditingTask(id); return }
    markSelfAction()
    load()
  }

  const groups: { key: keyof Data['counts']; items: Item[]; title: string; hint: string; Icon: typeof BellRing; tone: string }[] = data
    ? [
        { key: 'payments', items: data.payments ?? [], title: tx.payments, hint: tx.paymentsHint, Icon: Wallet, tone: 'text-emerald-700 bg-emerald-50' },
        { key: 'waiting', items: data.waiting, title: tx.waiting, hint: tx.waitingHint, Icon: MessageCircleWarning, tone: 'text-red-600 bg-red-50' },
        { key: 'tasks', items: data.tasks, title: tx.tasks, hint: tx.tasksHint, Icon: ListTodo, tone: 'text-amber-700 bg-amber-50' },
        { key: 'followUp', items: data.followUp, title: tx.followUp, hint: tx.followUpHint, Icon: BellRing, tone: 'text-primary bg-primary/10' },
        { key: 'stuck', items: data.stuck, title: tx.stuck, hint: tx.stuckHint, Icon: Hourglass, tone: 'text-muted-foreground bg-muted' },
      ]
    : []
  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">{tx.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{tx.subtitle}</p>
        </div>
        <button onClick={load} disabled={loading} className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold transition hover:bg-muted disabled:opacity-50">
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          {tx.refresh}
        </button>
      </div>

      <OnboardingChecklist />

      {data && total === 0 && (
        <div className="flex items-center gap-3 rounded-[28px] border border-border bg-card p-6 text-sm"><PartyPopper className="size-5 text-primary" />{tx.empty}</div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {groups.filter((g) => g.items.length).map(({ key, items, title, hint, Icon, tone }) => (
          <section key={key} className="rounded-[28px] border border-border bg-card p-5">
            <div className="mb-3 flex items-center gap-3">
              <span className={`grid size-9 place-items-center rounded-full ${tone}`}><Icon className="size-4" /></span>
              <div className="min-w-0">
                <p className="font-semibold">{title} <span className="text-muted-foreground">· {data!.counts[key]}</span></p>
                <p className="text-xs text-muted-foreground">{hint}</p>
              </div>
            </div>
            <ul className="divide-y divide-border">
              {items.map((it, i) => (
                <li key={`${it.kind}-${it.dealId ?? i}-${i}`} className="flex items-center gap-2">
                  {it.taskId && (
                    <button onClick={() => completeTask(it.taskId!)} title={tx.markDone} aria-label={tx.markDone} className="grid size-5 shrink-0 place-items-center rounded-full border border-border transition hover:border-primary hover:bg-primary/10" />
                  )}
                  <button
                    onClick={() => it.contactId && onOpenChat(it.contactId)}
                    disabled={!it.contactId}
                    className="flex w-full items-center gap-3 py-2.5 text-left transition hover:bg-muted/50 disabled:cursor-default"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{it.title}</p>
                      <p className="truncate text-xs text-muted-foreground">{[it.detail, it.assigneeName].filter(Boolean).join(' · ')}</p>
                    </div>
                    {it.kind === 'task' && new Date(it.since).getTime() > Date.now()
                      ? <span className="shrink-0 text-xs font-semibold text-muted-foreground">{tx.dueAt(new Date(it.since).toLocaleTimeString(INTL_LOCALE[locale], { hour: '2-digit', minute: '2-digit' }))}</span>
                      : it.kind === 'task'
                        ? <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600 dark:bg-red-500/10">{tx.overdue(elapsed(it.since, locale))}</span>
                        : <span className="shrink-0 text-xs font-semibold text-muted-foreground">{elapsed(it.since, locale)}</span>}
                    {it.contactId && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
                  </button>
                </li>
              ))}
            </ul>
            {data!.counts[key] > items.length && <p className="mt-2 text-xs text-muted-foreground">{tx.more(data!.counts[key] - items.length)}</p>}
          </section>
        ))}
      </div>
      {editingTask && <TaskEditor taskId={editingTask} onClose={() => setEditingTask(null)} onChanged={load} />}
    </div>
  )
}
