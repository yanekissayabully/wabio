'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '@/lib/i18n/context'

type Settings = { enabled: boolean; datasetId: string; testEventCode: string; currency: string; stageEvents: Record<string, string> }
type Stage = { id: string; name: string; isWon: boolean; isLost: boolean; pipelineId: string; pipeline: { name: string } }
type EventRow = { id: string; eventName: string; status: string; error: string | null; httpStatus: number | null; dealId: string | null; createdAt: string }
type AdContact = { id: string; name: string | null; waId: string; adHeadline: string | null; adSourceId: string | null; adClickAt: string | null }
type Data = { settings: Settings; stages: Stage[]; events: EventRow[]; adContacts: AdContact[]; eventOptions: string[]; hasAccount: boolean }

const input = 'w-full rounded-xl border border-border bg-background px-3 py-2 text-sm'
const btn = 'rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold transition hover:bg-muted disabled:opacity-50'

// Meta Conversions API (Click-to-WhatsApp): какие этапы воронки какое событие
// отправляют в Meta, журнал отправок и последние обращения из рекламы.
// Логика — lib/capi.ts; доступно владельцу и администраторам.
export function CapiPanel() {
  const { t, tr } = useLocale()
  const [data, setData] = useState<Data | null>(null)
  const [form, setForm] = useState<Settings | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [test, setTest] = useState({ ctwaClid: '', eventName: 'LeadSubmitted', value: '' })

  const load = useCallback(async () => {
    const res = await fetch('/api/capi')
    if (!res.ok) return
    const json: Data = await res.json()
    setData(json)
    setForm((prev) => prev ?? json.settings)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (!data || !form) return null

  async function run(key: string, fn: () => Promise<{ ok: boolean; text: string }>) {
    setBusy(key)
    setNote(null)
    try {
      setNote(await fn())
      await load()
    } catch {
      setNote({ ok: false, text: t('capi.networkError') })
    } finally {
      setBusy(null)
    }
  }

  const save = () =>
    run('save', async () => {
      const res = await fetch('/api/capi', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      return { ok: res.ok, text: res.ok ? t('capi.saved') : t('capi.saveFailed') }
    })

  const fetchDataset = () =>
    run('dataset', async () => {
      const res = await fetch('/api/capi/dataset', { method: 'POST' })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        setForm((f) => (f ? { ...f, datasetId: json.datasetId } : f))
        return { ok: true, text: t('capi.datasetOk') }
      }
      return { ok: false, text: tr(json.message) ?? t('capi.saveFailed') }
    })

  const sendTest = () =>
    run('test', async () => {
      const res = await fetch('/api/capi/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ctwaClid: test.ctwaClid, eventName: test.eventName, value: test.value ? Number(test.value) : undefined }),
      })
      const json = await res.json().catch(() => ({}))
      return { ok: res.ok, text: res.ok ? t('capi.testOk') : json.error ?? tr(json.message) ?? t('capi.saveFailed') }
    })

  const retry = (id: string) =>
    run(`retry-${id}`, async () => {
      const res = await fetch(`/api/capi/events/${id}/retry`, { method: 'POST' })
      const json = await res.json().catch(() => ({}))
      return { ok: res.ok, text: res.ok ? t('capi.testOk') : tr(json.error) ?? t('capi.saveFailed') }
    })

  const statusStyle = (s: string) => (s === 'SENT' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800')

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('capi.title')}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t('capi.desc')}</p>
      {!data.hasAccount && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{t('capi.noAccount')}</p>}

      <label className="mt-4 flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
        {t('capi.enable')}
      </label>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <span className="text-xs font-semibold text-muted-foreground">{t('capi.datasetId')}</span>
          <div className="mt-1 flex gap-2">
            <input className={input} value={form.datasetId} onChange={(e) => setForm({ ...form, datasetId: e.target.value })} placeholder="1234567890" />
            <button className={btn} onClick={fetchDataset} disabled={busy !== null || !data.hasAccount}>
              {t('capi.fetchDataset')}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="text-xs font-semibold text-muted-foreground">{t('capi.currency')}</span>
            <input className={`${input} mt-1`} value={form.currency} maxLength={3} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
          </div>
          <div>
            <span className="text-xs font-semibold text-muted-foreground">{t('capi.testCode')}</span>
            <input className={`${input} mt-1`} value={form.testEventCode} onChange={(e) => setForm({ ...form, testEventCode: e.target.value })} placeholder="TEST12345" />
          </div>
        </div>
      </div>

      <h4 className="mt-6 text-sm font-semibold">{t('capi.mapping')}</h4>
      <p className="text-xs text-muted-foreground">{t('capi.mappingHint')}</p>
      <div className="mt-2 flex flex-col gap-2">
        {data.stages.map((s, i) => (
          <div key={s.id} className="contents">
          {/* Этапы сгруппированы по воронкам: заголовок воронки перед её первым этапом (если воронок несколько). */}
          {new Set(data.stages.map((x) => x.pipelineId)).size > 1 && data.stages[i - 1]?.pipelineId !== s.pipelineId && (
            <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{s.pipeline.name}</p>
          )}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm">
            <span className="font-medium">{s.name}</span>
            <select
              className="rounded-lg border border-border bg-background px-2 py-1 text-sm"
              value={form.stageEvents[s.id] ?? ''}
              onChange={(e) => {
                const next = { ...form.stageEvents }
                if (e.target.value) next[s.id] = e.target.value
                else delete next[s.id]
                setForm({ ...form, stageEvents: next })
              }}
            >
              <option value="">{t('capi.noEvent')}</option>
              {data.eventOptions.map((ev) => (
                <option key={ev} value={ev}>
                  {ev}
                </option>
              ))}
            </select>
          </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className={`${btn} bg-ink text-ink-foreground`} onClick={save} disabled={busy !== null}>
          {t('capi.save')}
        </button>
        {note && <span className={`text-sm ${note.ok ? 'text-green-700' : 'text-red-600'}`}>{note.text}</span>}
      </div>

      <h4 className="mt-8 text-sm font-semibold">{t('capi.testTitle')}</h4>
      <p className="text-xs text-muted-foreground">{t('capi.testHint')}</p>
      <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-[2fr_1fr_1fr_auto]">
        <input className={input} placeholder="ctwa_clid" value={test.ctwaClid} onChange={(e) => setTest({ ...test, ctwaClid: e.target.value })} />
        <select className={input} value={test.eventName} onChange={(e) => setTest({ ...test, eventName: e.target.value })}>
          {data.eventOptions.map((ev) => (
            <option key={ev}>{ev}</option>
          ))}
        </select>
        <input className={input} placeholder={t('capi.value')} inputMode="numeric" value={test.value} onChange={(e) => setTest({ ...test, value: e.target.value.replace(/\D/g, '') })} />
        <button className={btn} onClick={sendTest} disabled={busy !== null || !test.ctwaClid.trim()}>
          {t('capi.sendTest')}
        </button>
      </div>

      <h4 className="mt-8 text-sm font-semibold">{t('capi.adContacts')}</h4>
      {data.adContacts.length === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">{t('capi.noAdContacts')}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {data.adContacts.map((c) => (
            <li key={c.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-border px-3 py-2">
              <span className="font-medium">{c.name || `+${c.waId}`}</span>
              <span className="text-xs text-muted-foreground">
                {c.adHeadline || c.adSourceId || '—'}
                {c.adClickAt ? ` · ${new Date(c.adClickAt).toLocaleString()}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}

      <h4 className="mt-8 text-sm font-semibold">{t('capi.log')}</h4>
      {data.events.length === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">{t('capi.noEvents')}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {data.events.map((e) => (
            <li key={e.id} className="rounded-xl border border-border px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusStyle(e.status)}`}>{e.status === 'SENT' ? t('capi.sent') : t('capi.failed')}</span>
                  <span className="font-medium">{e.eventName}</span>
                </span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {new Date(e.createdAt).toLocaleString()}
                  {e.status !== 'SENT' && (
                    <button className="font-semibold text-primary" onClick={() => retry(e.id)} disabled={busy !== null}>
                      {t('capi.retry')}
                    </button>
                  )}
                </span>
              </div>
              {e.error && <p className="mt-1 break-words text-xs text-red-600">{e.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
