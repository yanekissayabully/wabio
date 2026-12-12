'use client'

import { useEffect, useState } from 'react'
import { Plus, Check, ListChecks } from 'lucide-react'
import { TaskEditor } from '@/components/task-editor'
import { markSelfAction, LIVE_UPDATE_EVENT } from '@/lib/notify-bus'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Task = {
  id: string
  title: string
  dueAt: string | null
  done: boolean
  assigneeId: string | null
  assignee: { id: string; name: string | null; email: string } | null
  checklist: { id: string; done: boolean }[]
  deal?: { id: string; title: string } | null
}

// dealId — задачи конкретной сделки (встраивается в DealEditor).
// mineOnly — общий список "мои задачи" по всей компании (сайдбар инбокса).
// canDelete — только Владелец/Админ может удалять задачи (менеджер — нет).
export function TasksPanel({ dealId, mineOnly, currentUserId, canDelete }: { dealId?: string; mineOnly?: boolean; currentUserId?: string; canDelete?: boolean }) {
  const { t, tr, locale } = useLocale()
  const [tasks, setTasks] = useState<Task[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  async function load() {
    const url = dealId ? `/api/tasks?dealId=${dealId}` : '/api/tasks'
    const res = await fetch(url)
    if (!res.ok) return
    let list: Task[] = (await res.json()).tasks
    if (mineOnly && currentUserId) list = list.filter((t) => t.assigneeId === currentUserId && !t.done)
    setTasks(list)
  }

  useEffect(() => { load() }, [dealId])

  // Живое обновление — см. deals-board.tsx: коллега закрыл/назначил задачу,
  // список сам подтягивается без перезагрузки страницы.
  useEffect(() => {
    function onLiveUpdate() { load() }
    window.addEventListener(LIVE_UPDATE_EVENT, onLiveUpdate)
    return () => window.removeEventListener(LIVE_UPDATE_EVENT, onLiveUpdate)
  }, [dealId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(id: string, done: boolean) {
    const res = await fetch(`/api/tasks/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ done }) })
    if (!res.ok) {
      // Нельзя завершить без результата — открываем редактор, там можно
      // сразу написать текст или прикрепить файл и завершить.
      const json = await res.json().catch(() => null)
      if (json?.error === 'result_required') { setEditingId(id); return }
      return
    }
    markSelfAction()
    load()
  }

  const overdue = (task: Task) => task.dueAt && !task.done && new Date(task.dueAt).getTime() < Date.now()

  return (
    <div className={mineOnly ? 'rounded-[28px] border border-border bg-card p-5' : ''}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        {mineOnly && <h3 className="truncate font-display text-base font-semibold">{t('tasks.myTasks')}</h3>}
        {/* С подписью, а не голым «+»: на тесте кнопку создания задачи просто не нашли. */}
        <button onClick={() => setCreating(true)} className="ml-auto flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary/10 px-3 text-xs font-semibold text-primary transition hover:bg-primary/20"><Plus className="size-3.5" />{tr('Создать задачу')}</button>
      </div>
      <div className="flex flex-col gap-2">
        {tasks.length === 0 && <p className="text-sm text-muted-foreground">{mineOnly ? t('tasks.none') : t('tasks.noneForDeal')}</p>}
        {tasks.map((task) => {
          const checklistDone = task.checklist.filter((c) => c.done).length
          return (
            <div key={task.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${task.done ? 'border-border opacity-50' : overdue(task) ? 'border-red-300 bg-red-50' : 'border-border'}`}>
              <button onClick={() => toggle(task.id, !task.done)} className={`grid size-5 shrink-0 place-items-center rounded-full border transition ${task.done ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>
                {task.done && <Check className="size-3" />}
              </button>
              <button className="flex-1 text-left" onClick={() => setEditingId(task.id)}>
                <p className={task.done ? 'line-through' : ''}>{task.title}</p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  {task.dueAt && <span className={overdue(task) ? 'font-semibold text-red-600' : ''}>{overdue(task) && `${tr('Просрочено')} · `}{t('tasks.due', { date: new Date(task.dueAt).toLocaleString(INTL_LOCALE[locale]) })}</span>}
                  {mineOnly && task.deal && <span className="max-w-[220px] truncate">· {task.deal.title}</span>}
                  {task.checklist.length > 0 && <span className="flex items-center gap-0.5"><ListChecks className="size-3" />{checklistDone}/{task.checklist.length}</span>}
                  {!mineOnly && task.assignee && <span>· {task.assignee.name || task.assignee.email}</span>}
                </div>
              </button>
            </div>
          )
        })}
      </div>

      {(creating || editingId) && (
        <TaskEditor
          taskId={editingId ?? undefined}
          dealId={dealId}
          currentUserId={currentUserId}
          canDelete={canDelete}
          onClose={() => { setCreating(false); setEditingId(null) }}
          onChanged={load}
        />
      )}
    </div>
  )
}
