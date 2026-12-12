'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useRef, useState } from 'react'
import { X, Plus, Trash2, Check, Paperclip, FileText } from 'lucide-react'
import { markSelfAction } from '@/lib/notify-bus'
import { useLocale } from '@/lib/i18n/context'

type ChecklistItem = { id: string; text: string; done: boolean }
type Member = { id: string; email: string; name: string | null }
type Task = {
  id: string
  title: string
  description: string | null
  dueAt: string | null
  done: boolean
  assignee: { id: string; name: string | null; email: string } | null
  checklist: ChecklistItem[]
  resultText: string | null
  hasResultFile: boolean
  resultMediaFilename: string | null
}

// Полный редактор задачи — дата/время, описание, чек-лист произвольных
// пунктов, назначение на себя или любого другого сотрудника компании.
// Открывается и для создания новой задачи (taskId не передан), и для
// редактирования существующей.
// canDelete — только Владелец/Админ может удалять задачи (менеджер — нет,
// по решению пользователя, чтобы задачи не пропадали без следа).
// Срок — настоящий момент времени (по нему «Сегодня» и уведомления считают просрочку), а поле datetime-local —
// местное время браузера. Раньше в поле попадало UTC: менеджер в Алматы ставил 18:00, а в списке видел 23:00.
function toLocalInput(iso: string) {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
function fromLocalInput(v: string) {
  return v ? new Date(v).toISOString() : null
}

export function TaskEditor({
  taskId, dealId, currentUserId, canDelete, onClose, onChanged,
}: { taskId?: string; dealId?: string; currentUserId?: string; canDelete?: boolean; onClose: () => void; onChanged?: () => void }) {
  const { t, tr } = useLocale()
  const [task, setTask] = useState<Task | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [assigneeId, setAssigneeId] = useState(currentUserId ?? '')
  const [checklist, setChecklist] = useState<{ text: string; done: boolean; id?: string }[]>([])
  const [newItem, setNewItem] = useState('')
  const [saving, setSaving] = useState(false)

  // Результат выполнения — обязателен текстом или файлом, чтобы завершить
  // задачу (сервер проверяет это же самое ещё раз, это не только для красоты).
  const [resultText, setResultText] = useState('')
  const [resultFile, setResultFile] = useState<{ name: string } | null>(null)
  const [resultError, setResultError] = useState('')
  const [uploadingFile, setUploadingFile] = useState(false)
  const resultFileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/team').then((r) => (r.ok ? r.json() : null)).then((d) => d && setMembers(d.users))
  }, [])

  useEffect(() => {
    if (!taskId) return
    fetch(`/api/tasks/${taskId}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d) return
      const loaded: Task = d.task
      setTask(loaded)
      setTitle(loaded.title)
      setDescription(loaded.description ?? '')
      setDueAt(loaded.dueAt ? toLocalInput(loaded.dueAt) : '')
      setAssigneeId(loaded.assignee?.id ?? '')
      setChecklist(loaded.checklist.map((i) => ({ id: i.id, text: i.text, done: i.done })))
      setResultText(loaded.resultText ?? '')
      setResultFile(loaded.hasResultFile ? { name: loaded.resultMediaFilename || t('taskEditor.file') } : null)
    })
  }, [taskId])

  async function save() {
    if (!title.trim()) return
    setSaving(true)
    try {
      if (taskId) {
        await fetch(`/api/tasks/${taskId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, description, dueAt: fromLocalInput(dueAt), assigneeId: assigneeId || null }),
        })
        markSelfAction()
      } else {
        await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title, description, dueAt: fromLocalInput(dueAt), assigneeId: assigneeId || null, dealId,
            checklist: checklist.map((i) => i.text),
          }),
        })
        markSelfAction()
      }
      onChanged?.()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  async function addChecklistItem() {
    if (!newItem.trim()) return
    if (taskId) {
      const res = await fetch(`/api/tasks/${taskId}/checklist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: newItem }),
      })
      if (res.ok) {
        const { item } = await res.json()
        setChecklist((prev) => [...prev, { id: item.id, text: item.text, done: item.done }])
      }
    } else {
      setChecklist((prev) => [...prev, { text: newItem, done: false }])
    }
    setNewItem('')
  }

  async function toggleChecklistItem(index: number) {
    const item = checklist[index]
    const nextDone = !item.done
    setChecklist((prev) => prev.map((it, i) => (i === index ? { ...it, done: nextDone } : it)))
    if (taskId && item.id) {
      await fetch(`/api/tasks/${taskId}/checklist/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: nextDone }),
      })
    }
  }

  async function removeChecklistItem(index: number) {
    const item = checklist[index]
    setChecklist((prev) => prev.filter((_, i) => i !== index))
    if (taskId && item.id) {
      await fetch(`/api/tasks/${taskId}/checklist/${item.id}`, { method: 'DELETE' })
    }
  }

  async function toggleDone() {
    if (!taskId || !task) return
    setResultError('')
    const nextDone = !task.done
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: nextDone, resultText }),
    })
    if (!res.ok) {
      const json = await res.json().catch(() => null)
      setResultError(tr(json?.message) || t('taskEditor.completeFailed'))
      return
    }
    onChanged?.()
    onClose()
  }

  async function uploadResultFile(file: File) {
    if (!taskId) return
    setUploadingFile(true)
    setResultError('')
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch(`/api/tasks/${taskId}/result-file`, { method: 'POST', body: form })
      const json = await res.json().catch(() => null)
      if (!res.ok) { setResultError(tr(json?.message) || t('taskEditor.attachFailed')); return }
      setResultFile({ name: json.filename || file.name })
    } finally {
      setUploadingFile(false)
      if (resultFileInputRef.current) resultFileInputRef.current.value = ''
    }
  }

  async function removeResultFile() {
    if (!taskId) return
    setResultFile(null)
    await fetch(`/api/tasks/${taskId}/result-file`, { method: 'DELETE' })
  }

  async function remove() {
    if (!taskId) return
    if (!confirm(t('taskEditor.confirmDelete'))) return
    const res = await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' })
    if (!res.ok) {
      const json = await res.json().catch(() => null)
      alert(tr(json?.message) || t('taskEditor.deleteFailed'))
      return
    }
    onChanged?.()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-[28px] border border-border bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold">{taskId ? t('taskEditor.task') : t('taskEditor.newTask')}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
        </div>

        <div className="flex flex-col gap-4 text-sm">
          <Field label={t('taskEditor.name')}>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('taskEditor.namePlaceholder')} className={inp} />
          </Field>

          <Field label={t('taskEditor.description')}>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder={t('taskEditor.descriptionPlaceholder')} className={`${inp} h-auto resize-none py-2`} />
          </Field>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Field label={t('taskEditor.dateTime')}>
              <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className={inp} />
            </Field>
            <Field label={t('taskEditor.assignee')}>
              <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={inp}>
                <option value="">{t('taskEditor.notAssigned')}</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.id === currentUserId ? t('taskEditor.me') : (m.name || m.email)}</option>)}
              </select>
            </Field>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">{t('taskEditor.checklist')}</p>
            <div className="flex flex-col gap-1.5">
              {checklist.map((item, i) => (
                <div key={item.id ?? i} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5">
                  <button onClick={() => toggleChecklistItem(i)} className={`grid size-4 shrink-0 place-items-center rounded-full border transition ${item.done ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>
                    {item.done && <Check className="size-2.5" />}
                  </button>
                  <span className={`flex-1 text-xs ${item.done ? 'text-muted-foreground line-through' : ''}`}>{item.text}</span>
                  <button onClick={() => removeChecklistItem(i)} className="text-muted-foreground transition hover:text-red-600"><Trash2 className="size-3.5" /></button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addChecklistItem())}
                placeholder={t('taskEditor.addItem')}
                className="h-9 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
              />
              <button onClick={addChecklistItem} className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground transition hover:bg-border"><Plus className="size-4" /></button>
            </div>
          </div>

          {taskId && !task?.done && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">{t('taskEditor.resultHint')}</p>
              <textarea
                value={resultText}
                onChange={(e) => setResultText(e.target.value)}
                placeholder={t('taskEditor.resultPlaceholder')}
                rows={2}
                className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
              <div className="mt-2 flex items-center gap-2">
                <input ref={resultFileInputRef} type="file" className="hidden" onChange={(e) => e.target.files?.[0] && uploadResultFile(e.target.files[0])} />
                {resultFile ? (
                  <div className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-muted px-2.5 py-1.5 text-xs">
                    <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="flex-1 truncate">{resultFile.name}</span>
                    <a href={`/api/tasks/${taskId}/result-file`} target="_blank" rel="noreferrer" className="font-semibold text-primary">{t('taskEditor.open')}</a>
                    <button onClick={removeResultFile} className="text-muted-foreground transition hover:text-red-600"><Trash2 className="size-3.5" /></button>
                  </div>
                ) : (
                  <button
                    onClick={() => resultFileInputRef.current?.click()}
                    disabled={uploadingFile}
                    className="flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
                  >
                    <Paperclip className="size-3.5" />{uploadingFile ? t('taskEditor.uploading') : t('taskEditor.attachFile')}
                  </button>
                )}
              </div>
              {resultError && <p className="mt-1.5 text-[11px] text-red-600">{resultError}</p>}
            </div>
          )}

          {taskId && task?.done && (task.resultText || resultFile) && (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-2.5">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('taskEditor.result')}</p>
              {task.resultText && <p className="whitespace-pre-wrap text-xs">{task.resultText}</p>}
              {resultFile && (
                <a href={`/api/tasks/${taskId}/result-file`} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <FileText className="size-3.5" />{resultFile.name}
                </a>
              )}
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            {taskId ? (
              <div className="flex flex-wrap gap-2">
                <button onClick={toggleDone} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold transition hover:bg-muted">
                  {task?.done ? t('taskEditor.backToWork') : t('taskEditor.markDone')}
                </button>
                {canDelete && <button onClick={remove} className="rounded-lg px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50">{t('common.delete')}</button>}
              </div>
            ) : <span />}
            <button onClick={save} disabled={saving || !title.trim()} className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground transition active:scale-[0.97] disabled:opacity-50">
              {saving ? t('automations.saving') : t('common.save')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const inp = 'h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-1 flex-col gap-1.5"><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}</label>
}
