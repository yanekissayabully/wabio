'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Workflow, Plus, Trash2, ChevronDown, ChevronUp, ArrowLeft,
  MessageSquare, HelpCircle, Tag as TagIcon, UserCheck, ListTodo, Send as SendIcon, FlagOff, Star,
} from 'lucide-react'
import { TriggerFields, triggerLabels, initTriggerState, triggerStateToConfig, type TriggerType } from '@/components/trigger-fields'
import { useLocale } from '@/lib/i18n/context'

type NodeType = 'message' | 'question' | 'add_tag' | 'assign' | 'create_task' | 'send_template' | 'end'
type Branch = { id: string; keyword: string; next?: string }
type NodeData =
  | { type: 'message'; text: string; next?: string }
  | { type: 'question'; text: string; branches: Branch[] }
  | { type: 'add_tag'; tagId: string; next?: string }
  | { type: 'assign'; userId: string; next?: string }
  | { type: 'create_task'; title: string; next?: string }
  | { type: 'send_template'; templateId: string; next?: string }
  | { type: 'end' }

type Flow = {
  id: string
  name: string
  enabled: boolean
  triggerType: TriggerType
  triggerConfig: any
  nodes: Record<string, NodeData>
  startNodeId: string | null
  _count?: { runs: number }
}

type Tag = { id: string; name: string; color: string }
type Member = { id: string; name: string | null; email: string }
type Template = { id: string; name: string; status: string }

function nodeTypeLabels(t: (key: string) => string): Record<NodeType, string> {
  return {
    message: t('flows.node.message'), question: t('flows.node.question'), add_tag: t('flows.node.addTag'), assign: t('flows.node.assign'),
    create_task: t('flows.node.createTask'), send_template: t('flows.node.sendTemplate'), end: t('flows.node.end'),
  }
}
const NODE_ICONS: Record<NodeType, any> = {
  message: MessageSquare, question: HelpCircle, add_tag: TagIcon, assign: UserCheck, create_task: ListTodo, send_template: SendIcon, end: FlagOff,
}

function genId() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }

function emptyNode(type: NodeType): NodeData {
  if (type === 'message') return { type, text: '' }
  if (type === 'question') return { type, text: '', branches: [{ id: genId(), keyword: '' }] }
  if (type === 'add_tag') return { type, tagId: '' }
  if (type === 'assign') return { type, userId: '' }
  if (type === 'create_task') return { type, title: '' }
  if (type === 'send_template') return { type, templateId: '' }
  return { type: 'end' }
}

// Короткая подпись узла для карточки на холсте и для выпадающих списков "затем".
function nodeLabel(node: NodeData | undefined, tags: Tag[], members: Member[], templates: Template[], t: (key: string) => string): string {
  if (!node) return '—'
  if (node.type === 'message' || node.type === 'question') return node.text ? `«${node.text.slice(0, 28)}${node.text.length > 28 ? '…' : ''}»` : t('flows.empty')
  if (node.type === 'add_tag') return tags.find((tag) => tag.id === node.tagId)?.name || t('flows.tagNotChosen')
  if (node.type === 'assign') { const m = members.find((x) => x.id === node.userId); return m ? (m.name || m.email) : t('flows.assigneeNotChosen') }
  if (node.type === 'create_task') return node.title ? `«${node.title.slice(0, 28)}»` : t('flows.empty')
  if (node.type === 'send_template') return templates.find((tpl) => tpl.id === node.templateId)?.name || t('flows.templateNotChosen')
  return t('flows.node.end')
}

function outgoing(node: NodeData): string[] {
  if (node.type === 'question') return node.branches.map((b) => b.next).filter(Boolean) as string[]
  if (node.type === 'end') return []
  return node.next ? [node.next] : []
}

// Раскладка холста по уровням (BFS от стартового узла) — не drag&drop-канвас
// с точными координатами, а надёжный "слоями сверху вниз" вид: то же самое
// ощущение "блоки и стрелки", но без риска багов позиционирования, зато
// связи между блоками показаны явно текстом под каждой карточкой.
function computeLevels(nodes: Record<string, NodeData>, startNodeId: string | null): string[][] {
  const levels: string[][] = []
  const visited = new Set<string>()
  let frontier = startNodeId && nodes[startNodeId] ? [startNodeId] : []
  while (frontier.length) {
    levels.push(frontier)
    frontier.forEach((id) => visited.add(id))
    const next: string[] = []
    for (const id of frontier) {
      const node = nodes[id]
      if (!node) continue
      for (const nid of outgoing(node)) if (nid && nodes[nid] && !visited.has(nid) && !next.includes(nid)) next.push(nid)
    }
    frontier = next
  }
  const orphans = Object.keys(nodes).filter((id) => !visited.has(id))
  if (orphans.length) levels.push(orphans)
  return levels
}

// Визуальный конструктор цепочек ("бот из нескольких шагов") — фаза 2 поверх
// плоских правил (AutomationsPanel). Список ботов + полноэкранный (в рамках
// карточки) редактор с холстом шагов вместо модалки — конструктор большой,
// ему нужно место.
export function FlowsPanel() {
  const { t } = useLocale()
  const TRIGGER_LABELS = triggerLabels(t)
  const [flows, setFlows] = useState<Flow[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Flow | 'new' | null>(null)

  async function load() {
    const [fRes, tRes, mRes, tplRes] = await Promise.all([
      fetch('/api/flows'), fetch('/api/tags'), fetch('/api/team'), fetch('/api/templates'),
    ])
    if (fRes.ok) setFlows((await fRes.json()).flows)
    if (tRes.ok) setTags((await tRes.json()).tags)
    if (mRes.ok) setMembers((await mRes.json()).users)
    if (tplRes.ok) setTemplates((await tplRes.json()).templates)
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function toggleEnabled(f: Flow) {
    setFlows((prev) => prev.map((x) => (x.id === f.id ? { ...x, enabled: !x.enabled } : x)))
    await fetch(`/api/flows/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !f.enabled }) })
  }
  async function remove(id: string) {
    if (!confirm(t('flows.confirmDelete'))) return
    setFlows((prev) => prev.filter((x) => x.id !== id))
    await fetch(`/api/flows/${id}`, { method: 'DELETE' })
  }

  if (loading) return null

  if (editing) {
    return (
      <div className="rounded-[28px] border border-border bg-card p-6">
        <button onClick={() => setEditing(null)} className="mb-4 flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> {t('flows.backToList')}
        </button>
        <FlowEditor
          initial={editing === 'new' ? undefined : editing}
          tags={tags} members={members} templates={templates}
          onSaved={(saved) => {
            setFlows((prev) => (prev.some((x) => x.id === saved.id) ? prev.map((x) => (x.id === saved.id ? saved : x)) : [...prev, saved]))
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      </div>
    )
  }

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <div className="flex items-center gap-2">
        <Workflow className="size-5 text-primary" />
        <h3 className="font-display text-lg font-semibold">{t('flows.title')}</h3>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {t('flows.subtitle')}
      </p>

      <div className="mt-4 flex flex-col gap-2">
        {flows.map((f) => (
          <div key={f.id} className="flex items-center gap-2 rounded-2xl border border-border p-3">
            <label className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center">
              <input type="checkbox" checked={f.enabled} onChange={() => toggleEnabled(f)} className="peer sr-only" />
              <span className="absolute inset-0 rounded-full bg-muted transition peer-checked:bg-primary" />
              <span className="relative size-4 translate-x-0.5 rounded-full bg-card shadow transition peer-checked:translate-x-[18px]" />
            </label>
            <button onClick={() => setEditing(f)} className="flex min-w-0 flex-1 items-center text-left">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{f.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {TRIGGER_LABELS[f.triggerType]} · {t('flows.stepsCount', { count: Object.keys(f.nodes || {}).length })} · {t('flows.runsCount', { count: f._count?.runs ?? 0 })}
                </span>
              </span>
            </button>
            <button onClick={() => remove(f.id)} className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition hover:bg-red-50 hover:text-red-600">
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        {flows.length === 0 && <p className="text-sm text-muted-foreground">{t('flows.none')}</p>}
      </div>

      <button onClick={() => setEditing('new')} className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-primary">
        <Plus className="size-4" /> {t('flows.new')}
      </button>
    </div>
  )
}

function FlowEditor({
  initial, tags, members, templates, onSaved, onCancel,
}: {
  initial?: Flow
  tags: Tag[]; members: Member[]; templates: Template[]
  onSaved: (f: Flow) => void
  onCancel: () => void
}) {
  const { t, tr } = useLocale()
  const NODE_LABELS = nodeTypeLabels(t)
  const [name, setName] = useState(initial?.name ?? '')
  const [trigger, setTrigger] = useState(() => initTriggerState(initial?.triggerType, initial?.triggerConfig))
  const [nodes, setNodes] = useState<Record<string, NodeData>>(initial?.nodes ?? {})
  const [startNodeId, setStartNodeId] = useState<string | null>(initial?.startNodeId ?? null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const levels = useMemo(() => computeLevels(nodes, startNodeId), [nodes, startNodeId])
  const nodeIds = Object.keys(nodes)

  function addNode(type: NodeType) {
    const id = genId()
    setNodes((prev) => ({ ...prev, [id]: emptyNode(type) }))
    if (!startNodeId) setStartNodeId(id)
    setSelectedId(id)
  }
  function updateNode(id: string, next: NodeData) {
    setNodes((prev) => ({ ...prev, [id]: next }))
  }
  function removeNode(id: string) {
    setNodes((prev) => {
      const copy = { ...prev }
      delete copy[id]
      // отвязываем ссылки на удалённый узел, чтобы не остались "висячие" next/branches
      for (const key of Object.keys(copy)) {
        const n = copy[key]
        if (n.type === 'question') copy[key] = { ...n, branches: n.branches.map((b) => (b.next === id ? { ...b, next: undefined } : b)) }
        else if (n.type !== 'end' && n.next === id) copy[key] = { ...n, next: undefined } as NodeData
      }
      return copy
    })
    if (startNodeId === id) setStartNodeId(null)
    if (selectedId === id) setSelectedId(null)
  }

  async function save() {
    if (!name.trim()) { setError(t('flows.errNoName')); return }
    if (trigger.triggerType === 'KEYWORD' && !trigger.keywords.trim()) { setError(t('automations.errNoKeyword')); return }
    if (nodeIds.length === 0) { setError(t('flows.errNoSteps')); return }
    if (!startNodeId) { setError(t('flows.errNoStart')); return }
    for (const id of nodeIds) {
      const n = nodes[id]
      if ((n.type === 'message' || n.type === 'question') && !n.text.trim()) { setError(t('flows.errNoStepText')); return }
      if (n.type === 'add_tag' && !n.tagId) { setError(t('flows.errNoStepTag')); return }
      if (n.type === 'assign' && !n.userId) { setError(t('flows.errNoStepAssignee')); return }
      if (n.type === 'create_task' && !n.title.trim()) { setError(t('flows.errNoStepTask')); return }
      if (n.type === 'send_template' && !n.templateId) { setError(t('flows.errNoStepTemplate')); return }
      if (n.type === 'question' && !n.branches.some((b) => !b.keyword.trim())) { setError(t('flows.errNoElseBranch', { text: n.text.slice(0, 20) })); return }
    }

    setSaving(true)
    setError('')
    const url = initial ? `/api/flows/${initial.id}` : '/api/flows'
    const method = initial ? 'PATCH' : 'POST'
    const res = await fetch(url, {
      method, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, triggerType: trigger.triggerType, triggerConfig: triggerStateToConfig(trigger), nodes, startNodeId }),
    })
    const json = await res.json().catch(() => null)
    setSaving(false)
    if (!res.ok || !json?.ok) { setError(tr(json?.message) || t('automations.saveFailed')); return }
    onSaved(json.flow)
  }

  const selected = selectedId ? nodes[selectedId] : null

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <input
          value={name} onChange={(e) => setName(e.target.value)} placeholder={t('flows.namePlaceholder')}
          className="h-10 flex-1 rounded-xl border border-border bg-background px-3 outline-none focus:border-primary"
        />
      </div>
      <TriggerFields state={trigger} onChange={setTrigger} />

      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('flows.stepsLabel')}</p>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(NODE_LABELS) as NodeType[]).map((nt) => {
            const Icon = NODE_ICONS[nt]
            return (
              <button key={nt} onClick={() => addNode(nt)} className="flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground transition hover:bg-muted">
                <Plus className="size-3" /> <Icon className="size-3" /> {NODE_LABELS[nt]}
              </button>
            )
          })}
        </div>
      </div>

      {/* Холст — уровни сверху вниз (BFS от старта), связи подписаны текстом
          под каждой карточкой (надёжнее произвольных SVG-стрелок с координатами). */}
      <div className="overflow-x-auto rounded-2xl border border-dashed border-border bg-muted/30 p-4">
        {nodeIds.length === 0 && <p className="text-center text-xs text-muted-foreground">{t('flows.canvasEmpty')}</p>}
        <div className="flex flex-col items-center gap-6">
          {levels.map((level, li) => (
            <div key={li} className="flex flex-col items-center gap-2">
              {li > 0 && <div className="h-4 w-px bg-border" />}
              <div className="flex flex-wrap justify-center gap-3">
                {level.map((id) => {
                  const node = nodes[id]
                  const Icon = NODE_ICONS[node.type]
                  const isStart = startNodeId === id
                  return (
                    <div key={id} className={`w-56 rounded-xl border bg-card p-2.5 shadow-sm ${selectedId === id ? 'border-primary ring-1 ring-primary' : 'border-border'}`}>
                      <div className="flex items-center gap-1.5">
                        <Icon className="size-3.5 shrink-0 text-primary" />
                        <span className="text-xs font-semibold">{NODE_LABELS[node.type]}</span>
                        <button onClick={() => setStartNodeId(id)} title={isStart ? t('flows.startStep') : t('flows.makeStart')} className="ml-auto shrink-0">
                          <Star className={`size-3.5 ${isStart ? 'fill-primary text-primary' : 'text-muted-foreground'}`} />
                        </button>
                        <button onClick={() => removeNode(id)} className="shrink-0 text-muted-foreground hover:text-red-600"><Trash2 className="size-3.5" /></button>
                      </div>
                      <button onClick={() => setSelectedId(id)} className="mt-1 block w-full truncate text-left text-xs text-muted-foreground hover:text-foreground">
                        {nodeLabel(node, tags, members, templates, t)}
                      </button>
                      {node.type === 'question' ? (
                        <div className="mt-1.5 flex flex-col gap-0.5 border-t border-border pt-1.5">
                          {node.branches.map((b) => (
                            <span key={b.id} className="truncate text-[10px] text-muted-foreground">
                              {b.keyword.trim() ? `"${b.keyword}"` : t('flows.else')} → {b.next ? nodeLabel(nodes[b.next], tags, members, templates, t) : t('flows.end')}
                            </span>
                          ))}
                        </div>
                      ) : node.type !== 'end' ? (
                        <span className="mt-1.5 block truncate border-t border-border pt-1.5 text-[10px] text-muted-foreground">
                          → {node.next ? nodeLabel(nodes[node.next], tags, members, templates, t) : t('flows.end')}
                        </span>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {selected && selectedId && (
        <NodeEditor
          node={selected} allNodeIds={nodeIds} nodes={nodes}
          tags={tags} members={members} templates={templates}
          onChange={(next) => updateNode(selectedId, next)}
          onClose={() => setSelectedId(null)}
        />
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}

      <div className="flex items-center gap-2">
        <button onClick={save} disabled={saving} className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
          {saving ? t('automations.saving') : t('flows.saveBot')}
        </button>
        <button onClick={onCancel} className="h-9 rounded-xl px-4 text-xs font-semibold text-muted-foreground transition hover:bg-muted">
          {t('common.cancel')}
        </button>
      </div>
    </div>
  )
}

function NextSelect({ value, onChange, allNodeIds, nodes, excludeId, tags, members, templates }: {
  value?: string; onChange: (v: string | undefined) => void; allNodeIds: string[]; nodes: Record<string, NodeData>; excludeId?: string
  tags: Tag[]; members: Member[]; templates: Template[]
}) {
  const { t } = useLocale()
  const NODE_LABELS = nodeTypeLabels(t)
  return (
    <select
      value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}
      className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
    >
      <option value="">{t('flows.endOption')}</option>
      {allNodeIds.filter((id) => id !== excludeId).map((id) => (
        <option key={id} value={id}>{NODE_LABELS[nodes[id].type]}: {nodeLabel(nodes[id], tags, members, templates, t)}</option>
      ))}
    </select>
  )
}

function NodeEditor({ node, allNodeIds, nodes, tags, members, templates, onChange, onClose }: {
  node: NodeData; allNodeIds: string[]; nodes: Record<string, NodeData>
  tags: Tag[]; members: Member[]; templates: Template[]
  onChange: (n: NodeData) => void
  onClose: () => void
}) {
  const { t } = useLocale()
  const NODE_LABELS = nodeTypeLabels(t)
  return (
    <div className="rounded-2xl border border-border p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('flows.stepTitle', { type: NODE_LABELS[node.type] })}</p>
        <button onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground">{t('flows.collapse')}</button>
      </div>

      {node.type === 'message' && (
        <div className="flex flex-col gap-2">
          <textarea value={node.text} onChange={(e) => onChange({ ...node, text: e.target.value })} rows={2} placeholder={t('automations.textPlaceholder')} className="rounded-lg border border-border bg-background p-2 text-xs outline-none focus:border-primary" />
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {t('flows.then')} <NextSelect value={node.next} onChange={(v) => onChange({ ...node, next: v })} allNodeIds={allNodeIds} nodes={nodes} tags={tags} members={members} templates={templates} />
          </div>
        </div>
      )}

      {node.type === 'question' && (
        <div className="flex flex-col gap-2">
          <textarea value={node.text} onChange={(e) => onChange({ ...node, text: e.target.value })} rows={2} placeholder={t('flows.questionPlaceholder')} className="rounded-lg border border-border bg-background p-2 text-xs outline-none focus:border-primary" />
          <p className="text-[11px] text-muted-foreground">{t('flows.branchesHint')}</p>
          <div className="flex flex-col gap-1.5">
            {node.branches.map((b, i) => (
              <div key={b.id} className="flex items-center gap-1.5">
                <input
                  value={b.keyword} onChange={(e) => onChange({ ...node, branches: node.branches.map((x, xi) => (xi === i ? { ...x, keyword: e.target.value } : x)) })}
                  placeholder={t('flows.else')} className="h-9 w-28 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
                />
                <span className="text-xs text-muted-foreground">→</span>
                <NextSelect value={b.next} onChange={(v) => onChange({ ...node, branches: node.branches.map((x, xi) => (xi === i ? { ...x, next: v } : x)) })} allNodeIds={allNodeIds} nodes={nodes} tags={tags} members={members} templates={templates} />
                {node.branches.length > 1 && (
                  <button onClick={() => onChange({ ...node, branches: node.branches.filter((_, xi) => xi !== i) })} className="text-muted-foreground hover:text-red-600"><Trash2 className="size-3.5" /></button>
                )}
              </div>
            ))}
          </div>
          <button onClick={() => onChange({ ...node, branches: [...node.branches, { id: genId(), keyword: '' }] })} className="flex w-fit items-center gap-1 text-xs font-semibold text-primary">
            <Plus className="size-3.5" /> {t('flows.moreBranch')}
          </button>
        </div>
      )}

      {node.type === 'add_tag' && (
        <div className="flex items-center gap-2">
          <select value={node.tagId} onChange={(e) => onChange({ ...node, tagId: e.target.value })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
            <option value="">{t('automations.chooseTag')}</option>
            {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </select>
          <span className="text-xs text-muted-foreground">{t('flows.then')}</span>
          <NextSelect value={node.next} onChange={(v) => onChange({ ...node, next: v })} allNodeIds={allNodeIds} nodes={nodes} tags={tags} members={members} templates={templates} />
        </div>
      )}

      {node.type === 'assign' && (
        <div className="flex items-center gap-2">
          <select value={node.userId} onChange={(e) => onChange({ ...node, userId: e.target.value })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
            <option value="">{t('automations.chooseAssignee')}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
          </select>
          <span className="text-xs text-muted-foreground">{t('flows.then')}</span>
          <NextSelect value={node.next} onChange={(v) => onChange({ ...node, next: v })} allNodeIds={allNodeIds} nodes={nodes} tags={tags} members={members} templates={templates} />
        </div>
      )}

      {node.type === 'create_task' && (
        <div className="flex items-center gap-2">
          <input value={node.title} onChange={(e) => onChange({ ...node, title: e.target.value })} placeholder={t('automations.taskTextPlaceholder')} className="h-9 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary" />
          <span className="text-xs text-muted-foreground">{t('flows.then')}</span>
          <NextSelect value={node.next} onChange={(v) => onChange({ ...node, next: v })} allNodeIds={allNodeIds} nodes={nodes} tags={tags} members={members} templates={templates} />
        </div>
      )}

      {node.type === 'send_template' && (
        <div className="flex items-center gap-2">
          <select value={node.templateId} onChange={(e) => onChange({ ...node, templateId: e.target.value })} className="h-9 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
            <option value="">{t('automations.chooseTemplate')}</option>
            {templates.map((tpl) => <option key={tpl.id} value={tpl.id} disabled={tpl.status !== 'APPROVED'}>{tpl.name} {tpl.status !== 'APPROVED' ? `(${tpl.status})` : ''}</option>)}
          </select>
          <span className="text-xs text-muted-foreground">{t('flows.then')}</span>
          <NextSelect value={node.next} onChange={(v) => onChange({ ...node, next: v })} allNodeIds={allNodeIds} nodes={nodes} tags={tags} members={members} templates={templates} />
        </div>
      )}

      {node.type === 'end' && <p className="text-xs text-muted-foreground">{t('flows.endDesc')}</p>}
    </div>
  )
}
