'use client'

import { useEffect, useState } from 'react'
import { Plus, Trash2, Info, ChevronDown } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type FieldType = 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT'
type FieldRow = { id: string; name: string; type: FieldType; options: string[]; description: string | null; groupId: string | null }
type Group = { id: string; name: string; order: number }
type Value = { fieldId: string; value: string | null }

const ENDPOINTS = {
  deal: { fields: '/api/deal-fields', groups: '/api/deal-field-groups' },
  contact: { fields: '/api/contact-fields', groups: '/api/contact-field-groups' },
} as const

// Доп. поля сделки/контакта с группировкой — сворачиваемые блоки в карточке,
// как в amoCRM (пользователь прислал пример: часть полей без группы, часть
// собрана в один сворачиваемый блок вроде "Выявление потребности"). Один
// компонент на оба случая — deal/contact отличаются только эндпоинтами.
export function CustomFieldsSection({
  kind, values, onValueChange,
}: { kind: 'deal' | 'contact'; values: Value[]; onValueChange: (fieldId: string, value: string) => void }) {
  const { t, tr } = useLocale()
  const ep = ENDPOINTS[kind]
  const [fields, setFields] = useState<FieldRow[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [addingField, setAddingField] = useState(false)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<FieldType>('TEXT')
  const [newHint, setNewHint] = useState('')
  const [newGroupId, setNewGroupId] = useState('')
  const [addingGroup, setAddingGroup] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null)
  const [editHint, setEditHint] = useState('')
  const [editGroupId, setEditGroupId] = useState('')

  async function load() {
    const [fRes, gRes] = await Promise.all([fetch(ep.fields), fetch(ep.groups)])
    if (fRes.ok) setFields((await fRes.json()).fields)
    if (gRes.ok) setGroups((await gRes.json()).groups)
  }

  useEffect(() => { load() }, [kind])

  async function createField() {
    if (!newName.trim()) return
    await fetch(ep.fields, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName, type: newType, description: newHint || undefined, groupId: newGroupId || undefined }),
    })
    setNewName(''); setNewHint(''); setNewGroupId(''); setAddingField(false)
    load()
  }

  async function deleteField(id: string) {
    if (!confirm(t('customFields.confirmDeleteField'))) return
    await fetch(`${ep.fields}/${id}`, { method: 'DELETE' })
    load()
  }

  async function saveFieldSettings(id: string) {
    await fetch(`${ep.fields}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: editHint, groupId: editGroupId || null }),
    })
    setEditingFieldId(null)
    load()
  }

  async function createGroup() {
    if (!newGroupName.trim()) return
    await fetch(ep.groups, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newGroupName }) })
    setNewGroupName(''); setAddingGroup(false)
    load()
  }

  async function deleteGroup(id: string) {
    if (!confirm(t('customFields.confirmDeleteGroup'))) return
    await fetch(`${ep.groups}/${id}`, { method: 'DELETE' })
    load()
  }

  function toggle(groupId: string) {
    setCollapsed((prev) => { const next = new Set(prev); next.has(groupId) ? next.delete(groupId) : next.add(groupId); return next })
  }

  const ungrouped = fields.filter((f) => !f.groupId)
  const grouped = groups.map((g) => ({ group: g, fields: fields.filter((f) => f.groupId === g.id) }))

  function FieldRow({ field }: { field: FieldRow }) {
    const val = values.find((v) => v.fieldId === field.id)?.value ?? ''
    return (
      <div>
        <div className="flex items-end gap-2">
          <label className="flex flex-1 flex-col gap-1.5">
            <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              {field.name}
              <button
                onClick={() => { setEditingFieldId(editingFieldId === field.id ? null : field.id); setEditHint(field.description ?? ''); setEditGroupId(field.groupId ?? '') }}
                title={field.description || t('customFields.configureField')}
                className={`grid size-4 place-items-center rounded-full transition ${field.description ? 'text-primary' : 'text-muted-foreground/50 hover:text-muted-foreground'}`}
              >
                <Info className="size-3" />
              </button>
            </span>
            <input
              key={`${field.id}-${val ?? ''}`}
              type={field.type === 'NUMBER' ? 'number' : field.type === 'DATE' ? 'date' : 'text'}
              defaultValue={val}
              onBlur={(e) => onValueChange(field.id, e.target.value)}
              className={inp}
            />
          </label>
          <button onClick={() => deleteField(field.id)} title={t('customFields.deleteFieldTitle')} className="mb-0.5 grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-red-50 hover:text-red-600">
            <Trash2 className="size-4" />
          </button>
        </div>
        {editingFieldId === field.id && (
          <div className="mt-1.5 flex flex-col gap-1.5 rounded-lg border border-primary/30 bg-primary/5 p-2">
            <input value={editHint} onChange={(e) => setEditHint(e.target.value)} placeholder={t('customFields.hintPlaceholder')} className={inp} />
            <div className="flex gap-1.5">
              <select value={editGroupId} onChange={(e) => setEditGroupId(e.target.value)} className={`${inpBase} min-w-0 flex-1`}>
                <option value="">{t('customFields.noGroup')}</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
              <button onClick={() => saveFieldSettings(field.id)} className="shrink-0 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground">OK</button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('customFields.title')}</p>
        <div className="flex items-center gap-2">
          <button onClick={() => setAddingGroup((v) => !v)} className="flex items-center gap-1 text-xs font-semibold text-muted-foreground transition hover:text-foreground"><Plus className="size-3.5" />{t('customFields.group')}</button>
          <button onClick={() => setAddingField((v) => !v)} className="flex items-center gap-1 text-xs font-semibold text-primary"><Plus className="size-3.5" />{t('customFields.field')}</button>
        </div>
      </div>

      {addingGroup && (
        <div className="flex gap-2 rounded-xl border border-dashed border-border p-3">
          <input value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && createGroup()} placeholder={t('customFields.groupNamePlaceholder')} className={`${inpBase} min-w-0 flex-1`} />
          <button onClick={createGroup} className="shrink-0 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground">OK</button>
        </div>
      )}

      {addingField && (
        <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border p-3">
          {/* Название — отдельной строкой во всю ширину. Раньше оно стояло в ряд со списком типа, у которого было сразу
              w-full и w-28: побеждал w-full, и поле названия сжималось в узкую полоску. */}
          <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && createField()} placeholder={t('customFields.fieldNamePlaceholder')} aria-label={t('customFields.fieldNamePlaceholder')} className={inp} />
          <div className="flex gap-2">
            <select value={newType} onChange={(e) => setNewType(e.target.value as FieldType)} aria-label={tr("Тип поля")} className={`${inpBase} w-32 shrink-0`}>
              <option value="TEXT">{t('customFields.typeText')}</option>
              <option value="NUMBER">{t('customFields.typeNumber')}</option>
              <option value="DATE">{t('customFields.typeDate')}</option>
            </select>
            <select value={newGroupId} onChange={(e) => setNewGroupId(e.target.value)} aria-label={t('customFields.noGroup')} className={`${inpBase} min-w-0 flex-1`}>
              <option value="">{t('customFields.noGroup')}</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <input value={newHint} onChange={(e) => setNewHint(e.target.value)} placeholder={t('customFields.hintOptionalPlaceholder')} className={inp} />
          <button onClick={createField} className="self-start rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground">OK</button>
        </div>
      )}

      {ungrouped.map((f) => <FieldRow key={f.id} field={f} />)}

      {grouped.map(({ group, fields: groupFields }) => {
        const isCollapsed = collapsed.has(group.id)
        return (
          <div key={group.id} className="rounded-2xl border border-border">
            <div className="flex items-center justify-between px-3 py-2.5">
              <button onClick={() => toggle(group.id)} className="flex flex-1 items-center gap-2 text-left text-sm font-semibold">
                <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${isCollapsed ? '-rotate-90' : ''}`} />
                {group.name}
                <span className="text-xs font-normal text-muted-foreground">{groupFields.length}</span>
              </button>
              <button onClick={() => deleteGroup(group.id)} title={t('customFields.deleteGroupTitle')} className="grid size-6 place-items-center rounded-full text-muted-foreground/60 transition hover:bg-red-50 hover:text-red-600">
                <Trash2 className="size-3.5" />
              </button>
            </div>
            {!isCollapsed && (
              <div className="flex flex-col gap-3 border-t border-border p-3">
                {groupFields.length === 0 && <p className="text-xs text-muted-foreground">{t('customFields.noFieldsInGroup')}</p>}
                {groupFields.map((f) => <FieldRow key={f.id} field={f} />)}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

const inpBase = 'h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30'
const inp = `${inpBase} w-full`
