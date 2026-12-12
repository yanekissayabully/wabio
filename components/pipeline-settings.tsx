'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useState } from 'react'
import { X, Trash2, Star } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Pipeline = { id: string; name: string; isDefault: boolean; sources: string[] }
type Source = { id: string; label: string }

// Настройка воронки: название, с каких номеров и аккаунтов сюда падают новые заявки, основная, удаление.
export function PipelineSettings({ pipelineId, onClose, onChanged }: { pipelineId: string; onClose: () => void; onChanged: (deletedId?: string) => void }) {
  const { tr } = useLocale()
  const [pipeline, setPipeline] = useState<Pipeline | null>(null)
  const [all, setAll] = useState<Pipeline[]>([])
  const [sources, setSources] = useState<Source[]>([])
  const [name, setName] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/pipelines').then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d) return
      const p = d.pipelines.find((x: Pipeline) => x.id === pipelineId)
      setAll(d.pipelines)
      setSources(d.sources)
      if (p) {
        setPipeline(p)
        setName(p.name)
        setPicked(new Set(p.sources))
      }
    }).catch(() => null)
  }, [pipelineId])

  async function call(method: 'PATCH' | 'DELETE', body?: unknown) {
    setBusy(true)
    setError('')
    const res = await fetch(`/api/pipelines/${pipelineId}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    if (!res?.ok) { setError(tr(d.message) || tr("Не получилось")); return false }
    return true
  }

  if (!pipeline) return null
  const owner = (id: string) => all.find((p) => p.id !== pipelineId && p.sources.includes(id))
  const main = all.find((p) => p.isDefault)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-card p-5 shadow-2xl sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold">{tr("Настройка воронки")}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="rounded-full p-1.5 hover:bg-muted"><X className="size-4" /></button>
        </div>

        <label className="mt-4 block text-xs font-semibold text-muted-foreground">{tr("Название")}</label>
        <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary" />

        <p className="mt-5 text-sm font-semibold">{tr("Куда падают новые заявки")}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{tr("Отметьте номера и аккаунты, заявки с которых создаются в этой воронке. Остальные идут в основную.")}</p>
        <div className="mt-2 flex flex-col gap-1.5">
          {sources.length === 0 && <p className="text-xs text-muted-foreground">{tr("Каналы ещё не подключены.")}</p>}
          {sources.map((s) => {
            const other = owner(s.id)
            return (
              <label key={s.id} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
                <input type="checkbox" checked={picked.has(s.id)} onChange={() => { const n = new Set(picked); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); setPicked(n) }} className="size-4" />
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                {/* Куда реально пойдёт новая заявка с этого канала после сохранения: сюда, в другую воронку (где канал
                    отмечен) или в основную. Одна строка вместо общей подписи «сюда попадают со всех каналов». */}
                <span className={`shrink-0 text-[11px] ${picked.has(s.id) ? 'font-semibold text-primary' : 'text-muted-foreground'}`}>
                  {picked.has(s.id) || (!other && pipeline.isDefault) ? tr('→ сюда') : `→ ${other ? other.name : main ? `${main.name} (${tr('основная')})` : tr('основная')}`}
                </span>
              </label>
            )
          })}
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            disabled={busy || !name.trim()}
            onClick={async () => { if (await call('PATCH', { name, sources: [...picked] })) { onChanged(); onClose() } }}
            className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {tr("Сохранить")}
          </button>
          {!pipeline.isDefault && (
            <button disabled={busy} onClick={async () => { if (await call('PATCH', { isDefault: true })) { onChanged(); onClose() } }} className="flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold disabled:opacity-50">
              <Star className="size-4" />{tr("Сделать основной")}
            </button>
          )}
          {!pipeline.isDefault && (
            <button
              disabled={busy}
              onClick={async () => { if (window.confirm(tr("Удалить воронку «{0}» вместе с её этапами?", pipeline.name)) && (await call('DELETE'))) { onChanged(pipelineId); onClose() } }}
              className="ml-auto flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="size-4" />{tr("Удалить")}
            </button>
          )}
        </div>
        {pipeline.isDefault && <p className="mt-3 text-xs text-muted-foreground">{tr("Это основная воронка: сюда попадают заявки с каналов, которые не отмечены в других воронках. Куда идёт каждый канал — справа в списке.")}</p>}
      </div>
    </div>
  )
}
