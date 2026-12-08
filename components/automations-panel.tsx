'use client'

import { useEffect, useState } from 'react'
import { Bot, Plus, Trash2, ChevronDown, ChevronUp, History, CheckCircle2, XCircle } from 'lucide-react'
import { TriggerFields, triggerLabels, initTriggerState, triggerStateToConfig, type TriggerType, type PipelineOpt, BASE_TRIGGERS, RULE_ONLY_TRIGGERS } from '@/components/trigger-fields'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type ActionType = 'SEND_TEXT' | 'SEND_TEMPLATE' | 'ADD_TAG' | 'REMOVE_TAG' | 'ASSIGN' | 'CREATE_TASK' | 'MOVE_STAGE' | 'NOTIFY' | 'WEBHOOK'

type Action =
  | { type: 'SEND_TEXT'; text: string }
  | { type: 'SEND_TEMPLATE'; templateId: string }
  | { type: 'ADD_TAG'; tagId: string }
  | { type: 'ASSIGN'; userId: string }
  | { type: 'CREATE_TASK'; title: string }
  | { type: 'MOVE_STAGE'; stageId: string }
  | { type: 'REMOVE_TAG'; tagId: string }
  | { type: 'NOTIFY'; text: string }
  | { type: 'WEBHOOK'; url: string }

type Automation = {
  id: string
  name: string
  enabled: boolean
  triggerType: TriggerType
  triggerConfig: any
  actions: Action[]
  _count?: { runs: number }
}

type Tag = { id: string; name: string; color: string }
type Member = { id: string; name: string | null; email: string }
type Template = { id: string; name: string; status: string; language: string }
type Stage = { id: string; name: string; pipelineId: string }

function actionLabels(t: (key: string) => string): Record<ActionType, string> {
  return {
    SEND_TEXT: t('automations.action.sendText'),
    SEND_TEMPLATE: t('automations.action.sendTemplate'),
    ADD_TAG: t('automations.action.addTag'),
    ASSIGN: t('automations.action.assign'),
    CREATE_TASK: t('automations.action.createTask'),
    MOVE_STAGE: t('automations.action.moveStage'),
    REMOVE_TAG: t('automations.action.removeTag'),
    NOTIFY: t('automations.action.notify'),
    WEBHOOK: t('automations.action.webhook'),
  }
}

function emptyAction(type: ActionType): Action {
  if (type === 'SEND_TEXT') return { type, text: '' }
  if (type === 'SEND_TEMPLATE') return { type, templateId: '' }
  if (type === 'ADD_TAG') return { type, tagId: '' }
  if (type === 'ASSIGN') return { type, userId: '' }
  if (type === 'MOVE_STAGE') return { type, stageId: '' }
  if (type === 'REMOVE_TAG') return { type, tagId: '' }
  if (type === 'NOTIFY') return { type, text: '' }
  if (type === 'WEBHOOK') return { type, url: '' }
  return { type, title: '' }
}

// Простые правила-боты: триггер → действия. Список плюс форма создания на
// одной странице — без отдельного модала, чтобы конструктор было видно сразу
// целиком (пользователь просил именно такое ощущение — "собрать бота").
export function AutomationsPanel() {
  const { t } = useLocale()
  const TRIGGER_LABELS = triggerLabels(t)
  const [automations, setAutomations] = useState<Automation[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  async function load() {
    const [aRes, tRes, mRes, tplRes] = await Promise.all([
      fetch('/api/automations'), fetch('/api/tags'), fetch('/api/team'), fetch('/api/templates'),
    ])
    if (aRes.ok) setAutomations((await aRes.json()).automations)
    if (tRes.ok) setTags((await tRes.json()).tags)
    if (mRes.ok) setMembers((await mRes.json()).users)
    if (tplRes.ok) setTemplates((await tplRes.json()).templates)
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function toggleEnabled(a: Automation) {
    setAutomations((prev) => prev.map((x) => (x.id === a.id ? { ...x, enabled: !x.enabled } : x)))
    await fetch(`/api/automations/${a.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !a.enabled }) })
  }
  async function remove(id: string) {
    if (!confirm(t('automations.confirmDelete'))) return
    setAutomations((prev) => prev.filter((x) => x.id !== id))
    await fetch(`/api/automations/${id}`, { method: 'DELETE' })
  }

  if (loading) return null

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <div className="flex items-center gap-2">
        <Bot className="size-5 text-primary" />
        <h3 className="font-display text-lg font-semibold">{t('automations.title')}</h3>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {t('automations.subtitle')}
      </p>

      <div className="mt-4 flex flex-col gap-2">
        {automations.map((a) => (
          <div key={a.id} className="rounded-2xl border border-border">
            <div className="flex items-center gap-2 p-3">
              <label className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center">
                <input type="checkbox" checked={a.enabled} onChange={() => toggleEnabled(a)} className="peer sr-only" />
                <span className="absolute inset-0 rounded-full bg-muted transition peer-checked:bg-primary" />
                <span className="relative size-4 translate-x-0.5 rounded-full bg-card shadow transition peer-checked:translate-x-[18px]" />
              </label>
              <button onClick={() => setExpandedId(expandedId === a.id ? null : a.id)} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{a.name}</span>
                  <span className="block text-xs text-muted-foreground">{TRIGGER_LABELS[a.triggerType]} · {t('automations.firedCount', { count: a._count?.runs ?? 0 })}</span>
                </span>
                {expandedId === a.id ? <ChevronUp className="size-4 shrink-0 text-muted-foreground" /> : <ChevronDown className="size-4 shrink-0 text-muted-foreground" />}
              </button>
              <button onClick={() => remove(a.id)} className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition hover:bg-red-50 hover:text-red-600">
                <Trash2 className="size-4" />
              </button>
            </div>
            {expandedId === a.id && (
              <div className="border-t border-border p-3">
                <RunsLog automationId={a.id} />
                <AutomationForm
                  initial={a}
                  tags={tags} members={members} templates={templates}
                  onSaved={(updated) => { setAutomations((prev) => prev.map((x) => (x.id === updated.id ? updated : x))); setExpandedId(null) }}
                  onCancel={() => setExpandedId(null)}
                />
              </div>
            )}
          </div>
        ))}
        {automations.length === 0 && !creating && <p className="text-sm text-muted-foreground">{t('automations.none')}</p>}
      </div>

      {creating ? (
        <div className="mt-4 rounded-2xl border border-dashed border-border p-3">
          <AutomationForm
            tags={tags} members={members} templates={templates}
            onSaved={(created) => { setAutomations((prev) => [...prev, created]); setCreating(false) }}
            onCancel={() => setCreating(false)}
          />
        </div>
      ) : (
        <button onClick={() => setCreating(true)} className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-primary">
          <Plus className="size-4" /> {t('automations.new')}
        </button>
      )}
    </div>
  )
}

function AutomationForm({
  initial, tags, members, templates, onSaved, onCancel,
}: {
  initial?: Automation
  tags: Tag[]; members: Member[]; templates: Template[]
  onSaved: (a: Automation) => void
  onCancel: () => void
}) {
  const { t, tr } = useLocale()
  const ACTION_LABELS = actionLabels(t)
  const [name, setName] = useState(initial?.name ?? '')
  const [trigger, setTrigger] = useState(() => initTriggerState(initial?.triggerType, initial?.triggerConfig))
  const [actions, setActions] = useState<Action[]>(initial?.actions?.length ? initial.actions : [emptyAction('SEND_TEXT')])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [stages, setStages] = useState<Stage[]>([])
  const [pipelines, setPipelines] = useState<PipelineOpt[]>([])
  useEffect(() => {
    fetch('/api/stages').then((r) => (r.ok ? r.json() : null)).then((d) => { setStages(d?.stages ?? []); setPipelines(d?.pipelines ?? []) }).catch(() => null)
  }, [])

  function updateAction(i: number, next: Action) {
    setActions((prev) => prev.map((a, idx) => (idx === i ? next : a)))
  }

  async function save() {
    if (!name.trim()) { setError(t('automations.errNoName')); return }
    if (trigger.triggerType === 'KEYWORD' && !trigger.keywords.trim()) { setError(t('automations.errNoKeyword')); return }
    for (const a of actions) {
      if (a.type === 'SEND_TEXT' && !a.text.trim()) { setError(t('automations.errNoText')); return }
      if (a.type === 'SEND_TEMPLATE' && !a.templateId) { setError(t('automations.errNoTemplate')); return }
      if (a.type === 'ADD_TAG' && !a.tagId) { setError(t('automations.errNoTag')); return }
      if (a.type === 'ASSIGN' && !a.userId) { setError(t('automations.errNoAssignee')); return }
      if (a.type === 'CREATE_TASK' && !a.title.trim()) { setError(t('automations.errNoTaskText')); return }
      if (a.type === 'MOVE_STAGE' && !a.stageId) { setError(t('automations.errNoStage')); return }
      if (a.type === 'REMOVE_TAG' && !a.tagId) { setError(t('automations.errNoTag')); return }
      if (a.type === 'NOTIFY' && !a.text.trim()) { setError(t('automations.errNoText')); return }
      if (a.type === 'WEBHOOK' && !/^https:\/\//.test(a.url.trim())) { setError(t('automations.webhookHint')); return }
    }

    setSaving(true)
    setError('')
    const url = initial ? `/api/automations/${initial.id}` : '/api/automations'
    const method = initial ? 'PATCH' : 'POST'
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, triggerType: trigger.triggerType, triggerConfig: triggerStateToConfig(trigger), actions }) })
    const json = await res.json().catch(() => null)
    setSaving(false)
    if (!res.ok || !json?.ok) { setError(tr(json?.message) || t('automations.saveFailed')); return }
    onSaved(json.automation)
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <input
        value={name} onChange={(e) => setName(e.target.value)} placeholder={t('automations.namePlaceholder')}
        className="h-10 rounded-xl border border-border bg-background px-3 outline-none focus:border-primary"
      />

      <TriggerFields types={[...BASE_TRIGGERS, ...RULE_ONLY_TRIGGERS]} state={trigger} onChange={setTrigger} pipelines={pipelines} stages={stages} />

      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('automations.whatToDo')}</p>
        <div className="flex flex-col gap-2">
          {actions.map((a, i) => (
            <div key={i} className="flex items-start gap-2 rounded-xl border border-border p-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <select
                  value={a.type}
                  onChange={(e) => updateAction(i, emptyAction(e.target.value as ActionType))}
                  className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
                >
                  {(Object.keys(ACTION_LABELS) as ActionType[]).map((key) => <option key={key} value={key}>{ACTION_LABELS[key]}</option>)}
                </select>

                {a.type === 'SEND_TEXT' && (
                  <textarea
                    value={a.text} onChange={(e) => updateAction(i, { ...a, text: e.target.value })} rows={2} placeholder={t('automations.textPlaceholder')}
                    className="rounded-lg border border-border bg-background p-2 text-xs outline-none focus:border-primary"
                  />
                )}
                {a.type === 'SEND_TEMPLATE' && (
                  <select value={a.templateId} onChange={(e) => updateAction(i, { ...a, templateId: e.target.value })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                    <option value="">{t('automations.chooseTemplate')}</option>
                    {templates.map((tpl) => <option key={tpl.id} value={tpl.id} disabled={tpl.status !== 'APPROVED'}>{tpl.name} {tpl.status !== 'APPROVED' ? `(${tpl.status})` : ''}</option>)}
                  </select>
                )}
                {a.type === 'REMOVE_TAG' && (
                  <select value={a.tagId} onChange={(e) => updateAction(i, { ...a, tagId: e.target.value })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                    <option value="">{t('automations.chooseTag')}</option>
                    {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
                  </select>
                )}
                {a.type === 'NOTIFY' && (
                  <input
                    value={a.text} onChange={(e) => updateAction(i, { ...a, text: e.target.value })} placeholder={t('automations.notifyPlaceholder')}
                    className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
                  />
                )}
                {a.type === 'WEBHOOK' && (
                  <>
                    <input
                      value={a.url} onChange={(e) => updateAction(i, { ...a, url: e.target.value })} placeholder="https://hook.eu1.make.com/…"
                      className="h-9 rounded-lg border border-border bg-background px-2 font-mono text-xs outline-none focus:border-primary"
                    />
                    <p className="text-[11px] text-muted-foreground">{t('automations.webhookHint')}</p>
                  </>
                )}
                {a.type === 'ADD_TAG' && (
                  <select value={a.tagId} onChange={(e) => updateAction(i, { ...a, tagId: e.target.value })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                    <option value="">{t('automations.chooseTag')}</option>
                    {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
                  </select>
                )}
                {a.type === 'ASSIGN' && (
                  <select value={a.userId} onChange={(e) => updateAction(i, { ...a, userId: e.target.value })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                    <option value="">{t('automations.chooseAssignee')}</option>
                    {members.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
                  </select>
                )}
                {a.type === 'MOVE_STAGE' && (
                  <select value={a.stageId} onChange={(e) => updateAction(i, { ...a, stageId: e.target.value })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                    <option value="">{t('automations.chooseStage')}</option>
                    {pipelines.length > 1
                      ? pipelines.map((p) => (
                          <optgroup key={p.id} label={p.name}>
                            {stages.filter((s) => s.pipelineId === p.id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                          </optgroup>
                        ))
                      : stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                )}
                {a.type === 'CREATE_TASK' && (
                  <input
                    value={a.title} onChange={(e) => updateAction(i, { ...a, title: e.target.value })} placeholder={t('automations.taskTextPlaceholder')}
                    className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
                  />
                )}
              </div>
              {actions.length > 1 && (
                <button onClick={() => setActions((prev) => prev.filter((_, idx) => idx !== i))} className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
        <button onClick={() => setActions((prev) => [...prev, emptyAction('SEND_TEXT')])} className="mt-2 flex items-center gap-1 text-xs font-semibold text-primary">
          <Plus className="size-3.5" /> {t('automations.moreAction')}
        </button>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      <div className="flex items-center gap-2">
        <button onClick={save} disabled={saving} className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
          {saving ? t('automations.saving') : t('common.save')}
        </button>
        <button onClick={onCancel} className="h-9 rounded-xl px-4 text-xs font-semibold text-muted-foreground transition hover:bg-muted">
          {t('common.cancel')}
        </button>
      </div>
    </div>
  )
}

// Журнал срабатываний правила: когда, по какому клиенту, всё ли получилось (и что именно не вышло).
function RunsLog({ automationId }: { automationId: string }) {
  const { t, locale } = useLocale()
  const [open, setOpen] = useState(false)
  const [runs, setRuns] = useState<{ id: string; at: string; ok: boolean; detail: string | null; contact: string; contactId: string | null }[] | null>(null)
  async function toggle() {
    setOpen((v) => !v)
    if (!runs) {
      const d = await fetch(`/api/automations/${automationId}/runs`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      setRuns(d?.runs ?? [])
    }
  }
  return (
    <div className="mb-3">
      <button onClick={toggle} className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"><History className="size-3.5" />{t('automations.runs')}</button>
      {open && runs && (
        <ul className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-border text-xs">
          {runs.length === 0 && <li className="p-3 text-muted-foreground">{t('automations.runsEmpty')}</li>}
          {runs.map((r) => (
            <li key={r.id} className="flex items-start gap-2 border-b border-border p-2.5 last:border-0">
              {r.ok ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 size-3.5 shrink-0 text-red-600" />}
              <span className="min-w-0 flex-1">
                {r.contactId ? <a href={`/inbox?chat=${r.contactId}`} className="font-semibold text-primary">{r.contact}</a> : <span className="font-semibold">{r.contact}</span>}
                <span className="text-muted-foreground"> · {new Date(r.at).toLocaleString(INTL_LOCALE[locale])}</span>
                {r.detail && <span className="block break-words text-red-600">{r.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
