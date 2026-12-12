'use client'

import { useEffect, useState } from 'react'
import { Plus, Trash2, Info, ChevronDown, Settings2 } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { normalizePhone, normalizeTime, parseOptions, visibleInPipeline } from '@/lib/custom-fields'

type FieldType = 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'BOOLEAN' | 'PHONE' | 'TIME'
type FieldRow = { id: string; name: string; type: FieldType; options: string[]; description: string | null; groupId: string | null; pipelineIds?: string[] }
type Group = { id: string; name: string; order: number; pipelineIds?: string[] }
type Value = { fieldId: string; value: string | null }
type Pipeline = { id: string; name: string }

const ENDPOINTS = {
  deal: { fields: '/api/deal-fields', groups: '/api/deal-field-groups' },
  contact: { fields: '/api/contact-fields', groups: '/api/contact-field-groups' },
} as const

// Доп. поля сделки/контакта с группировкой — сворачиваемые блоки в карточке,
// как в amoCRM (пользователь прислал пример: часть полей без группы, часть
// собрана в один сворачиваемый блок вроде "Выявление потребности"). Один
// компонент на оба случая — deal/contact отличаются только эндпоинтами.
// У сделки поле и группу можно ограничить воронками (pipelineId — воронка открытой сделки): поля цветочной
// воронки не видны в сделках другой воронки и наоборот. Пустой список воронок — поле видно везде.
export function CustomFieldsSection({
  kind, values, onValueChange, pipelineId,
}: { kind: 'deal' | 'contact'; values: Value[]; onValueChange: (fieldId: string, value: string) => void; pipelineId?: string | null }) {
  const { t, tr } = useLocale()
  const ep = ENDPOINTS[kind]
  const [fields, setFields] = useState<FieldRow[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [pipelines, setPipelines] = useState<Pipeline[]>([])
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [addingField, setAddingField] = useState(false)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<FieldType>('TEXT')
  const [newOptions, setNewOptions] = useState('')
  const [newHint, setNewHint] = useState('')
  const [newGroupId, setNewGroupId] = useState('')
  const [newPipelines, setNewPipelines] = useState<string[]>([])
  const [addError, setAddError] = useState('')
  const [addingGroup, setAddingGroup] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null)
  const [editHint, setEditHint] = useState('')
  const [editGroupId, setEditGroupId] = useState('')
  const [editOptions, setEditOptions] = useState('')
  const [editPipelines, setEditPipelines] = useState<string[]>([])
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
  const [groupPipelines, setGroupPipelines] = useState<string[]>([])

  const multiPipeline = kind === 'deal' && pipelines.length > 1

  async function load() {
    const [fRes, gRes, pRes] = await Promise.all([fetch(ep.fields), fetch(ep.groups), kind === 'deal' ? fetch('/api/stages') : Promise.resolve(null)])
    if (fRes.ok) setFields((await fRes.json()).fields)
    if (gRes.ok) setGroups((await gRes.json()).groups)
    if (pRes?.ok) setPipelines((await pRes.json()).pipelines ?? [])
  }

  useEffect(() => { load() }, [kind])

  const TYPE_LABELS: Record<FieldType, string> = {
    TEXT: t('customFields.typeText'),
    NUMBER: t('customFields.typeNumber'),
    DATE: t('customFields.typeDate'),
    SELECT: tr('Список'),
    BOOLEAN: tr('Да / нет'),
    PHONE: tr('Телефон'),
    TIME: tr('Время / интервал'),
  }

  function openAdd() {
    setAddingField((v) => !v)
    setAddError('')
    // В компании несколько воронок — новое поле по умолчанию только для воронки открытой сделки.
    setNewPipelines(pipelineId && kind === 'deal' ? [pipelineId] : [])
  }

  async function createField() {
    if (!newName.trim()) return
    setAddError('')
    const res = await fetch(ep.fields, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName,
        type: newType,
        options: newType === 'SELECT' ? parseOptions(newOptions) : undefined,
        description: newHint || undefined,
        groupId: newGroupId || undefined,
        pipelineIds: multiPipeline ? newPipelines : undefined,
      }),
    })
    if (!res.ok) {
      const j = await res.json().catch(() => ({}))
      setAddError(j.message ? tr(j.message) : tr('Не получилось сохранить'))
      return
    }
    setNewName(''); setNewHint(''); setNewGroupId(''); setNewOptions(''); setNewType('TEXT'); setAddingField(false)
    load()
  }

  async function deleteField(id: string) {
    if (!confirm(t('customFields.confirmDeleteField'))) return
    await fetch(`${ep.fields}/${id}`, { method: 'DELETE' })
    load()
  }

  function openFieldSettings(field: FieldRow) {
    setEditingFieldId(editingFieldId === field.id ? null : field.id)
    setEditHint(field.description ?? '')
    setEditGroupId(field.groupId ?? '')
    setEditOptions(field.options.join('\n'))
    setEditPipelines(field.pipelineIds ?? [])
  }

  async function saveFieldSettings(field: FieldRow) {
    await fetch(`${ep.fields}/${field.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: editHint,
        groupId: editGroupId || null,
        ...(field.type === 'SELECT' ? { options: parseOptions(editOptions) } : {}),
        ...(multiPipeline ? { pipelineIds: editPipelines } : {}),
      }),
    })
    setEditingFieldId(null)
    load()
  }

  async function saveGroupPipelines(id: string) {
    await fetch(`${ep.groups}/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pipelineIds: groupPipelines }) })
    setEditingGroupId(null)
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

  // Что видно в этой сделке: поле своей воронки в группе своей воронки.
  const inPipeline = (ids?: string[]) => kind !== 'deal' || visibleInPipeline(ids, pipelineId)
  const visibleGroups = groups.filter((g) => inPipeline(g.pipelineIds))
  const visibleFields = fields.filter((f) => inPipeline(f.pipelineIds) && (!f.groupId || visibleGroups.some((g) => g.id === f.groupId) || !groups.some((g) => g.id === f.groupId)))
  const ungrouped = visibleFields.filter((f) => !f.groupId || !groups.some((g) => g.id === f.groupId))
  const grouped = visibleGroups.map((g) => ({ group: g, fields: visibleFields.filter((f) => f.groupId === g.id) }))

  function pipelinePicker(value: string[], onChange: (v: string[]) => void) {
    if (!multiPipeline) return null
    return (
      <div className="rounded-lg border border-border bg-background p-2">
        <p className="text-[11px] font-semibold text-muted-foreground">{tr('Показывать в воронках')}</p>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
          {pipelines.map((p) => (
            <label key={p.id} className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={value.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((x) => x !== p.id))} className="size-3.5" />
              {p.name}
            </label>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">{tr('Ничего не отмечено — во всех воронках')}</p>
      </div>
    )
  }

  function valueInput(field: FieldRow, val: string) {
    const key = `${field.id}-${val}`
    if (field.type === 'SELECT') {
      const opts = val && !field.options.includes(val) ? [val, ...field.options] : field.options
      return (
        <select key={key} defaultValue={val} onChange={(e) => onValueChange(field.id, e.target.value)} className={inp}>
          <option value="">{tr('— не выбрано —')}</option>
          {opts.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      )
    }
    if (field.type === 'BOOLEAN') {
      return (
        <select key={key} defaultValue={val} onChange={(e) => onValueChange(field.id, e.target.value)} className={inp}>
          <option value="">{tr('— не выбрано —')}</option>
          <option value="true">{tr('Да')}</option>
          <option value="false">{tr('Нет')}</option>
        </select>
      )
    }
    if (field.type === 'PHONE' || field.type === 'TIME') {
      const fix = field.type === 'PHONE' ? normalizePhone : normalizeTime
      return (
        <input
          key={key}
          type={field.type === 'PHONE' ? 'tel' : 'text'}
          inputMode={field.type === 'PHONE' ? 'tel' : 'text'}
          placeholder={field.type === 'PHONE' ? '+7 700 000 00 00' : '13:00–13:30'}
          defaultValue={val}
          onBlur={(e) => {
            const raw = e.target.value.trim()
            const fixed = raw ? fix(raw) ?? raw : ''
            e.target.value = fixed
            onValueChange(field.id, fixed)
          }}
          className={inp}
        />
      )
    }
    return (
      <input
        key={key}
        type={field.type === 'NUMBER' ? 'number' : field.type === 'DATE' ? 'date' : 'text'}
        defaultValue={val}
        onBlur={(e) => onValueChange(field.id, e.target.value)}
        className={inp}
      />
    )
  }

  function fieldRow(field: FieldRow) {
    const val = values.find((v) => v.fieldId === field.id)?.value ?? ''
    return (
      <div key={field.id}>
        <div className="flex items-end gap-2">
          <label className="flex flex-1 flex-col gap-1.5">
            <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              {field.name}
              <button
                onClick={() => openFieldSettings(field)}
                title={field.description || t('customFields.configureField')}
                className={`grid size-4 place-items-center rounded-full transition ${field.description ? 'text-primary' : 'text-muted-foreground/50 hover:text-muted-foreground'}`}
              >
                <Info className="size-3" />
              </button>
            </span>
            {valueInput(field, val)}
          </label>
          <button onClick={() => deleteField(field.id)} title={t('customFields.deleteFieldTitle')} className="mb-0.5 grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-red-50 hover:text-red-600">
            <Trash2 className="size-4" />
          </button>
        </div>
        {editingFieldId === field.id && (
          <div className="mt-1.5 flex flex-col gap-1.5 rounded-lg border border-primary/30 bg-primary/5 p-2">
            <p className="text-[11px] text-muted-foreground">{tr('Тип поля')}: {TYPE_LABELS[field.type] ?? field.type}</p>
            <input value={editHint} onChange={(e) => setEditHint(e.target.value)} placeholder={t('customFields.hintPlaceholder')} className={inp} />
            {field.type === 'SELECT' && (
              <textarea value={editOptions} onChange={(e) => setEditOptions(e.target.value)} rows={4} placeholder={tr('Варианты — по одному на строку')} className={`${inpBase} h-auto w-full py-2`} />
            )}
            {pipelinePicker(editPipelines, setEditPipelines)}
            <div className="flex gap-1.5">
              <select value={editGroupId} onChange={(e) => setEditGroupId(e.target.value)} className={`${inpBase} min-w-0 flex-1`}>
                <option value="">{t('customFields.noGroup')}</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
              <button onClick={() => saveFieldSettings(field)} className="shrink-0 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground">OK</button>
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
          <button onClick={openAdd} className="flex items-center gap-1 text-xs font-semibold text-primary"><Plus className="size-3.5" />{t('customFields.field')}</button>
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
          <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && newType !== 'SELECT' && createField()} placeholder={t('customFields.fieldNamePlaceholder')} aria-label={t('customFields.fieldNamePlaceholder')} className={inp} />
          <div className="flex gap-2">
            <select value={newType} onChange={(e) => setNewType(e.target.value as FieldType)} aria-label={tr('Тип поля')} className={`${inpBase} w-40 shrink-0`}>
              {(Object.keys(TYPE_LABELS) as FieldType[]).map((k) => <option key={k} value={k}>{TYPE_LABELS[k]}</option>)}
            </select>
            <select value={newGroupId} onChange={(e) => setNewGroupId(e.target.value)} aria-label={t('customFields.noGroup')} className={`${inpBase} min-w-0 flex-1`}>
              <option value="">{t('customFields.noGroup')}</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          {newType === 'SELECT' && (
            <textarea value={newOptions} onChange={(e) => setNewOptions(e.target.value)} rows={4} placeholder={tr('Варианты — по одному на строку')} className={`${inpBase} h-auto w-full py-2`} />
          )}
          <input value={newHint} onChange={(e) => setNewHint(e.target.value)} placeholder={t('customFields.hintOptionalPlaceholder')} className={inp} />
          {pipelinePicker(newPipelines, setNewPipelines)}
          {addError && <p className="text-xs text-red-600">{addError}</p>}
          <button onClick={createField} className="self-start rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground">OK</button>
        </div>
      )}

      {ungrouped.map((f) => fieldRow(f))}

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
              {multiPipeline && (
                <button onClick={() => { setEditingGroupId(editingGroupId === group.id ? null : group.id); setGroupPipelines(group.pipelineIds ?? []) }} title={tr('Показывать в воронках')} className="grid size-6 place-items-center rounded-full text-muted-foreground/60 transition hover:bg-muted hover:text-foreground">
                  <Settings2 className="size-3.5" />
                </button>
              )}
              <button onClick={() => deleteGroup(group.id)} title={t('customFields.deleteGroupTitle')} className="grid size-6 place-items-center rounded-full text-muted-foreground/60 transition hover:bg-red-50 hover:text-red-600">
                <Trash2 className="size-3.5" />
              </button>
            </div>
            {editingGroupId === group.id && (
              <div className="flex flex-col gap-1.5 border-t border-border p-3">
                {pipelinePicker(groupPipelines, setGroupPipelines)}
                <button onClick={() => saveGroupPipelines(group.id)} className="self-start rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">OK</button>
              </div>
            )}
            {!isCollapsed && (
              <div className="flex flex-col gap-3 border-t border-border p-3">
                {groupFields.length === 0 && <p className="text-xs text-muted-foreground">{t('customFields.noFieldsInGroup')}</p>}
                {groupFields.map((f) => fieldRow(f))}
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
