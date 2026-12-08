'use client'

import { EscapeClose } from '@/components/escape-close'
import { useMemo, useState } from 'react'
import Papa from 'papaparse'
import { X, Upload } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type FieldOption = { key: string; label: string }
type Stage = { id: string; name: string }
type Member = { id: string; name: string | null; email: string }

function delimiters(t: (key: string) => string) {
  return [
    { value: ',', label: t('importModal.comma') },
    { value: ';', label: t('importModal.semicolon') },
    { value: '\t', label: t('importModal.tab') },
  ]
}

// Один модальный импортёр для контактов и сделок — разница только в списке
// полей для сопоставления и (для сделок) паре доп. настроек по умолчанию.
// Сам CSV разбирается в браузере (papaparse) — на сервер уходят уже готовые
// строки + карта "колонка → поле CRM", как в примере с amoCRM, который
// показал пользователь.
export function ImportModal({
  kind, fields, stages, members, endpoint, onClose, onDone,
}: {
  kind: 'contacts' | 'deals'
  fields: FieldOption[]
  stages?: Stage[]
  members?: Member[]
  endpoint: string
  onClose: () => void
  onDone: () => void
}) {
  const { t, tr } = useLocale()
  const DELIMITERS = delimiters(t)
  const [delimiter, setDelimiter] = useState(';')
  const [skipFirstRow, setSkipFirstRow] = useState(true)
  const [allRows, setAllRows] = useState<string[][]>([])
  const [mapping, setMapping] = useState<Record<number, string>>({})
  const [tagName, setTagName] = useState('')
  const [updateExisting, setUpdateExisting] = useState(false)
  const [defaultStageId, setDefaultStageId] = useState(stages?.[0]?.id ?? '')
  const [defaultAssigneeId, setDefaultAssigneeId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<{ created: number; updated: number; skipped: number; errors: { row: number; message: string }[] } | null>(null)

  const headerRow = skipFirstRow ? allRows[0] : null
  const dataRows = skipFirstRow ? allRows.slice(1) : allRows
  const previewRow = dataRows[0] ?? []
  const columnCount = useMemo(() => allRows.reduce((max, r) => Math.max(max, r.length), 0), [allRows])

  function parseFile(f: File, delim: string) {
    setError('')
    setResult(null)
    Papa.parse(f, {
      delimiter: delim,
      skipEmptyLines: true,
      complete: (res) => {
        const rows = (res.data as string[][]).filter((r) => r.length > 0)
        setAllRows(rows)
        // Автоугадывание по заголовкам первой строки — просто удобство,
        // всегда можно поправить руками в дропдауне.
        if (rows[0]) {
          const guessed: Record<number, string> = {}
          rows[0].forEach((h, i) => {
            const low = h.trim().toLowerCase()
            const match = fields.find((f2) => f2.key !== 'skip' && (low.includes(f2.label.toLowerCase().split(' ')[0]) || f2.key.toLowerCase() === low))
            if (match) guessed[i] = match.key
          })
          setMapping(guessed)
        }
      },
      error: (err) => setError(tr(err.message) || t('importModal.readFailed')),
    })
  }

  function onFile(f: File) {
    setFile(f)
    parseFile(f, delimiter)
  }

  function onDelimiterChange(next: string) {
    setDelimiter(next)
    if (file) parseFile(file, next)
  }

  async function submit() {
    if (dataRows.length === 0) { setError(t('importModal.noData')); return }
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: dataRows,
          mapping,
          tagName: tagName || undefined,
          updateExisting,
          ...(kind === 'deals' ? { defaultStageId: defaultStageId || undefined, defaultAssigneeId: defaultAssigneeId || undefined } : {}),
        }),
      })
      const json = await res.json()
      if (!res.ok) { setError(tr(json.message) || t('importModal.importFailed')); return }
      setResult(json)
      onDone()
    } catch {
      setError(t('inbox.networkError'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-border bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold">{kind === 'contacts' ? t('importModal.titleContacts') : t('importModal.titleDeals')}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
        </div>

        {result ? (
          <div className="flex flex-col gap-3 text-sm">
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
              <p className="font-semibold">{t('importModal.done')}</p>
              <p className="mt-1 text-muted-foreground">{t('importModal.resultSummary', { created: result.created, updated: result.updated, skipped: result.skipped })}</p>
            </div>
            {result.errors.length > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-xl border border-border p-3 text-xs text-muted-foreground">
                {result.errors.map((e, i) => <p key={i}>{t('importModal.rowError', { row: e.row, message: e.message })}</p>)}
              </div>
            )}
            <button onClick={onClose} className="h-10 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition active:scale-[0.98]">{t('common.close')}</button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 text-sm">
            {allRows.length === 0 ? (
              <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground transition hover:border-primary/40 hover:text-primary">
                <Upload className="size-6" />
                <span className="text-sm font-medium">{t('importModal.chooseFile')}</span>
                <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
              </label>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-xs text-muted-foreground">{t('importModal.fileInfo', { name: file?.name ?? '', rows: allRows.length })}</span>
                  <label className="flex items-center gap-2 text-xs">
                    {t('importModal.delimiter')}
                    <select
                      value={delimiter}
                      onChange={(e) => onDelimiterChange(e.target.value)}
                      className="h-8 rounded-lg border border-border bg-background px-2 outline-none focus:border-primary"
                    >
                      {DELIMITERS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs">
                    <input type="checkbox" checked={skipFirstRow} onChange={(e) => setSkipFirstRow(e.target.checked)} />
                    {t('importModal.skipFirstRow')}
                  </label>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-border">
                  <table className="w-full text-left text-xs">
                    {headerRow && (
                      <thead>
                        <tr className="border-b border-border bg-muted text-muted-foreground">
                          {Array.from({ length: columnCount }).map((_, i) => <th key={i} className="whitespace-nowrap p-2 font-medium">{headerRow[i] ?? t('importModal.column', { n: i + 1 })}</th>)}
                        </tr>
                      </thead>
                    )}
                    <tbody>
                      <tr className="border-b border-border">
                        {Array.from({ length: columnCount }).map((_, i) => <td key={i} className="max-w-[160px] truncate whitespace-nowrap p-2">{previewRow[i] ?? ''}</td>)}
                      </tr>
                      <tr>
                        {Array.from({ length: columnCount }).map((_, i) => (
                          <td key={i} className="p-2">
                            <select
                              value={mapping[i] ?? 'skip'}
                              onChange={(e) => setMapping((prev) => ({ ...prev, [i]: e.target.value }))}
                              className="h-8 w-full rounded-lg border border-border bg-background px-1.5 text-[11px] outline-none focus:border-primary"
                            >
                              {fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                            </select>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-muted-foreground">{t('importModal.createTagOptional')}</span>
                    <input value={tagName} onChange={(e) => setTagName(e.target.value)} placeholder={tr("импорт_{0}", new Date().toISOString().slice(5, 10).replace('-', ''))} className={inp} />
                  </label>
                  {kind === 'deals' && stages && (
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-muted-foreground">{t('importModal.defaultStage')}</span>
                      <select value={defaultStageId} onChange={(e) => setDefaultStageId(e.target.value)} className={inp}>
                        {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </label>
                  )}
                  {kind === 'deals' && members && (
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-muted-foreground">{t('importModal.defaultAssignee')}</span>
                      <select value={defaultAssigneeId} onChange={(e) => setDefaultAssigneeId(e.target.value)} className={inp}>
                        <option value="">{t('taskEditor.notAssigned')}</option>
                        {members.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
                      </select>
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} />
                    {t('importModal.allowUpdate')}
                  </label>
                </div>

                {error && <p className="text-xs text-red-600">{error}</p>}

                <div className="flex justify-end gap-2 border-t border-border pt-4">
                  <button onClick={() => { setAllRows([]); setFile(null); setMapping({}) }} className="rounded-lg border border-border px-4 py-2 text-xs font-semibold transition hover:bg-muted">{t('importModal.chooseAnotherFile')}</button>
                  <button onClick={submit} disabled={submitting} className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground transition active:scale-[0.97] disabled:opacity-50">
                    {submitting ? t('importModal.importing') : t('importModal.importCount', { count: dataRows.length })}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

const inp = 'h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30'
