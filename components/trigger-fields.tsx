'use client'

import { useState } from 'react'
import { useLocale } from '@/lib/i18n/context'

export type TriggerType = 'KEYWORD' | 'NEW_CONTACT' | 'NO_REPLY_TIMEOUT' | 'OUTSIDE_HOURS' | 'CLIENT_SILENT' | 'DOCUMENT_SIGNED' | 'PAYMENT_RECEIVED' | 'PAYMENT_FULL' | 'DEAL_CREATED' | 'STAGE_CHANGED' | 'DEAL_WON' | 'DEAL_LOST' | 'DEAL_STUCK'
// Условия, которые умеют только плоские правила (AutomationsPanel), не боты-цепочки.
export const RULE_ONLY_TRIGGERS: TriggerType[] = ['CLIENT_SILENT', 'DEAL_CREATED', 'STAGE_CHANGED', 'DEAL_STUCK', 'DEAL_WON', 'DEAL_LOST', 'DOCUMENT_SIGNED', 'PAYMENT_RECEIVED', 'PAYMENT_FULL']
export type PipelineOpt = { id: string; name: string }
export type StageOpt = { id: string; name: string; pipelineId: string }
const DOC_TYPE_LABELS: Record<string, string> = { QUOTE: 'КП', INVOICE: 'Счёт', CONTRACT: 'Договор', ACT: 'Акт' }

// Условия, которые понимают и правила, и боты-цепочки. CLIENT_SILENT пока умеют только правила (AutomationsPanel).
export const BASE_TRIGGERS: TriggerType[] = ['KEYWORD', 'NEW_CONTACT', 'NO_REPLY_TIMEOUT', 'OUTSIDE_HOURS']

// Раньше был статический словарь — стал функцией от t(), т.к. лейблы триггеров
// используются и в списках (AutomationsPanel/FlowsPanel), не только внутри
// самой формы TriggerFields, а список не всегда рендерит саму форму рядом.
export function triggerLabels(t: (key: string) => string): Record<TriggerType, string> {
  return {
    KEYWORD: t('trigger.keyword'),
    NEW_CONTACT: t('trigger.newContact'),
    NO_REPLY_TIMEOUT: t('trigger.noReplyTimeout'),
    OUTSIDE_HOURS: t('trigger.outsideHours'),
    CLIENT_SILENT: t('trigger.clientSilent'),
    DOCUMENT_SIGNED: t('trigger.documentSigned'),
    PAYMENT_RECEIVED: t('trigger.paymentReceived'),
    PAYMENT_FULL: t('trigger.paymentFull'),
    DEAL_CREATED: t('trigger.dealCreated'),
    STAGE_CHANGED: t('trigger.stageChanged'),
    DEAL_WON: t('trigger.dealWon'),
    DEAL_LOST: t('trigger.dealLost'),
    DEAL_STUCK: t('trigger.dealStuck'),
  }
}

function weekDays(t: (key: string) => string) {
  return [
    { v: 1, label: t('trigger.day.mon') }, { v: 2, label: t('trigger.day.tue') }, { v: 3, label: t('trigger.day.wed') }, { v: 4, label: t('trigger.day.thu') },
    { v: 5, label: t('trigger.day.fri') }, { v: 6, label: t('trigger.day.sat') }, { v: 0, label: t('trigger.day.sun') },
  ]
}

export function minutesToTime(m: number) {
  const h = Math.floor(m / 60).toString().padStart(2, '0')
  const mm = (m % 60).toString().padStart(2, '0')
  return `${h}:${mm}`
}
export function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export type TriggerState = {
  triggerType: TriggerType
  keywords: string
  afterMinutes: number
  startTime: string
  endTime: string
  days: Set<number>
  docTypes: Set<string>
  pipelineIds: Set<string>
  stageIds: Set<string>
  stuckDays: number
}

export function initTriggerState(triggerType?: TriggerType, config?: any): TriggerState {
  return {
    triggerType: triggerType ?? 'KEYWORD',
    keywords: (config?.keywords ?? []).join(', '),
    afterMinutes: config?.afterMinutes ?? 30,
    startTime: minutesToTime(config?.startMinute ?? 9 * 60),
    endTime: minutesToTime(config?.endMinute ?? 18 * 60),
    days: new Set(config?.days ?? [1, 2, 3, 4, 5]),
    docTypes: new Set(config?.docTypes ?? []),
    pipelineIds: new Set(config?.pipelineIds ?? []),
    stageIds: new Set(config?.stageIds ?? []),
    stuckDays: config?.days ?? 3,
  }
}

export function triggerStateToConfig(s: TriggerState) {
  if (s.triggerType === 'KEYWORD') return { keywords: s.keywords.split(',').map((k) => k.trim()).filter(Boolean) }
  if (s.triggerType === 'NO_REPLY_TIMEOUT' || s.triggerType === 'CLIENT_SILENT') return { afterMinutes: Number(s.afterMinutes) || 30 }
  if (s.triggerType === 'OUTSIDE_HOURS') return { startMinute: timeToMinutes(s.startTime), endMinute: timeToMinutes(s.endTime), days: Array.from(s.days) }
  if (s.triggerType === 'DOCUMENT_SIGNED') return { docTypes: Array.from(s.docTypes) }
  if (s.triggerType === 'DEAL_CREATED' || s.triggerType === 'DEAL_WON' || s.triggerType === 'DEAL_LOST') return { pipelineIds: Array.from(s.pipelineIds) }
  if (s.triggerType === 'STAGE_CHANGED') return { stageIds: Array.from(s.stageIds) }
  if (s.triggerType === 'DEAL_STUCK') return { stageIds: Array.from(s.stageIds), days: Math.max(1, Math.round(Number(s.stuckDays) || 3)) }
  return {}
}

// Форма настройки условия срабатывания — общая для плоских правил
// (AutomationsPanel) и визуальных цепочек (FlowsPanel), чтобы "ключевые
// слова" и "рабочие часы" выглядели и вели себя одинаково в обоих местах.
export function TriggerFields({ state, onChange, types = BASE_TRIGGERS, pipelines = [], stages = [] }: { state: TriggerState; onChange: (next: TriggerState) => void; types?: TriggerType[]; pipelines?: PipelineOpt[]; stages?: StageOpt[] }) {
  const { t, tr } = useLocale()
  const TRIGGER_LABELS = triggerLabels(t)
  const DAYS = weekDays(t)
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('trigger.whenLabel')}</p>
      <select
        value={state.triggerType}
        onChange={(e) => onChange({ ...state, triggerType: e.target.value as TriggerType })}
        className="h-10 w-full rounded-xl border border-border bg-background px-3 outline-none focus:border-primary"
      >
        {types.map((key) => <option key={key} value={key}>{TRIGGER_LABELS[key]}</option>)}
      </select>

      {state.triggerType === 'KEYWORD' && (
        <>
          <input
            value={state.keywords} onChange={(e) => onChange({ ...state, keywords: e.target.value })} placeholder={t('trigger.keywordsPlaceholder')}
            className="mt-2 h-10 w-full rounded-xl border border-border bg-background px-3 outline-none focus:border-primary"
          />
          <p className="mt-1 text-xs text-muted-foreground">{t('trigger.keywordsHint')}</p>
        </>
      )}

      {state.triggerType === 'NO_REPLY_TIMEOUT' && (
        <div className="mt-2 flex items-center gap-2">
          <input
            type="number" min={1} value={state.afterMinutes} onChange={(e) => onChange({ ...state, afterMinutes: Number(e.target.value) })}
            className="h-10 w-24 rounded-xl border border-border bg-background px-3 outline-none focus:border-primary"
          />
          <span className="text-xs text-muted-foreground">{t('trigger.minutesNoReply')}</span>
        </div>
      )}

      {state.triggerType === 'CLIENT_SILENT' && (
        <>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="number" min={1} value={state.afterMinutes} onChange={(e) => onChange({ ...state, afterMinutes: Number(e.target.value) })}
              className="h-10 w-24 rounded-xl border border-border bg-background px-3 outline-none focus:border-primary"
            />
            <span className="text-xs text-muted-foreground">{t('trigger.minutesClientSilent')}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t('trigger.clientSilentHint')}</p>
        </>
      )}

      {(state.triggerType === 'DEAL_CREATED' || state.triggerType === 'DEAL_WON' || state.triggerType === 'DEAL_LOST') && pipelines.length > 1 && (
        <div className="mt-2">
          <Chips items={pipelines.map((p) => ({ id: p.id, label: p.name }))} selected={state.pipelineIds} onChange={(pipelineIds) => onChange({ ...state, pipelineIds })} />
          <p className="mt-1 text-xs text-muted-foreground">{t('trigger.pipelinesHint')}</p>
        </div>
      )}

      {(state.triggerType === 'STAGE_CHANGED' || state.triggerType === 'DEAL_STUCK') && (
        <div className="mt-2">
          {state.triggerType === 'DEAL_STUCK' && (
            <div className="mb-2 flex items-center gap-2">
              <input
                type="number" min={1} max={365} value={state.stuckDays} onChange={(e) => onChange({ ...state, stuckDays: Number(e.target.value) })}
                className="h-10 w-24 rounded-xl border border-border bg-background px-3 outline-none focus:border-primary"
              />
              <span className="text-xs text-muted-foreground">{t('trigger.stuckDays')}</span>
            </div>
          )}
          <Chips
            items={stages.map((s) => ({ id: s.id, label: pipelines.length > 1 ? `${pipelines.find((p) => p.id === s.pipelineId)?.name ?? ''} · ${s.name}` : s.name }))}
            selected={state.stageIds}
            onChange={(stageIds) => onChange({ ...state, stageIds })}
          />
          <p className="mt-1 text-xs text-muted-foreground">{t('trigger.stagesHint')}</p>
        </div>
      )}

      {state.triggerType === 'DOCUMENT_SIGNED' && (
        <div className="mt-2">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(DOC_TYPE_LABELS).map(([v, label]) => (
              <button
                key={v} type="button"
                onClick={() => onChange({ ...state, docTypes: new Set(state.docTypes.has(v) ? [...state.docTypes].filter((x) => x !== v) : [...state.docTypes, v]) })}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${state.docTypes.has(v) ? 'bg-ink text-ink-foreground' : 'bg-muted text-muted-foreground'}`}
              >
                {tr(label)}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t('trigger.docTypesHint')}</p>
        </div>
      )}

      {state.triggerType === 'OUTSIDE_HOURS' && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <input type="time" value={state.startTime} onChange={(e) => onChange({ ...state, startTime: e.target.value })} className="h-10 rounded-xl border border-border bg-background px-2 outline-none focus:border-primary" />
            <span className="text-xs text-muted-foreground">—</span>
            <input type="time" value={state.endTime} onChange={(e) => onChange({ ...state, endTime: e.target.value })} className="h-10 rounded-xl border border-border bg-background px-2 outline-none focus:border-primary" />
            <span className="text-xs text-muted-foreground">{t('trigger.workingHours')}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((d) => (
              <button
                key={d.v} type="button"
                onClick={() => onChange({ ...state, days: new Set(state.days.has(d.v) ? [...state.days].filter((x) => x !== d.v) : [...state.days, d.v]) })}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${state.days.has(d.v) ? 'bg-ink text-ink-foreground' : 'bg-muted text-muted-foreground'}`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// Выбор нескольких вариантов кнопками-«чипами» (воронки, этапы).
function Chips({ items, selected, onChange }: { items: { id: string; label: string }[]; selected: Set<string>; onChange: (next: Set<string>) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((it) => (
        <button
          key={it.id} type="button"
          onClick={() => { const next = new Set(selected); if (next.has(it.id)) next.delete(it.id); else next.add(it.id); onChange(next) }}
          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${selected.has(it.id) ? 'bg-ink text-ink-foreground' : 'bg-muted text-muted-foreground'}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  )
}
