'use client'

import { labelStages } from '@/lib/stage-labels'
import { useEffect, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { ImportModal } from '@/components/import-modal'
import { useLocale } from '@/lib/i18n/context'

type Stage = { id: string; name: string }
type Member = { id: string; name: string | null; email: string }
type CustomField = { id: string; name: string }
type Tag = { id: string; name: string }

function contactFields(t: (key: string) => string) {
  return [
    { key: 'skip', label: t('importExport.fieldSkip') },
    { key: 'waId', label: t('importExport.fieldPhoneRequired') },
    { key: 'name', label: t('importExport.fieldName') },
    { key: 'tags', label: t('importExport.fieldTags') },
  ]
}

function dealFieldsBase(t: (key: string) => string) {
  return [
    { key: 'skip', label: t('importExport.fieldSkip') },
    { key: 'waId', label: t('importExport.fieldContactPhoneRequired') },
    { key: 'contactName', label: t('importExport.fieldContactName') },
    { key: 'title', label: t('importExport.fieldDealTitle') },
    { key: 'stage', label: t('importExport.fieldStage') },
    { key: 'assignee', label: t('importExport.fieldAssignee') },
    { key: 'budget', label: t('importExport.fieldBudget') },
    { key: 'source', label: t('importExport.fieldSource') },
    { key: 'channel', label: t('importExport.fieldChannel') },
    { key: 'tags', label: t('importExport.fieldTags') },
  ]
}

// Импорт/экспорт контактов и сделок с сопоставлением колонок CSV под поля
// CRM — тот же принцип, что в amoCRM: выбор разделителя, "не импортировать
// первую строку", дропдаун на каждую колонку.
export function ImportExportPanel() {
  const { t } = useLocale()
  const CONTACT_FIELDS = contactFields(t)
  const DEAL_FIELDS_BASE = dealFieldsBase(t)
  const [stages, setStages] = useState<Stage[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [customFields, setCustomFields] = useState<CustomField[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [importing, setImporting] = useState<'contacts' | 'deals' | null>(null)

  // Фильтры экспорта — необязательные, пустое значение = без фильтра по
  // этому измерению. Те же измерения, что и на доске сделок/в рассылке.
  const [dealStageFilter, setDealStageFilter] = useState('')
  const [dealAssigneeFilter, setDealAssigneeFilter] = useState('')
  const [dealTagFilter, setDealTagFilter] = useState('')
  const [dealFrom, setDealFrom] = useState('')
  const [dealTo, setDealTo] = useState('')
  const [contactTagFilter, setContactTagFilter] = useState('')
  const [contactFrom, setContactFrom] = useState('')
  const [contactTo, setContactTo] = useState('')

  useEffect(() => {
    Promise.all([
      fetch('/api/stages').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/team').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/deal-fields').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/tags').then((r) => (r.ok ? r.json() : null)),
    ]).then(([s, team, f, tg]) => {
      if (s) setStages(labelStages(s.stages, s.pipelines))
      if (team) setMembers(team.users)
      if (f) setCustomFields(f.fields)
      if (tg) setTags(tg.tags)
    })
  }, [])

  const dealFields = [...DEAL_FIELDS_BASE, ...customFields.map((f) => ({ key: `custom:${f.id}`, label: f.name }))]

  const dealExportParams = new URLSearchParams()
  if (dealStageFilter) dealExportParams.set('stageId', dealStageFilter)
  if (dealAssigneeFilter) dealExportParams.set('assigneeId', dealAssigneeFilter)
  if (dealTagFilter) dealExportParams.set('tagId', dealTagFilter)
  if (dealFrom) dealExportParams.set('from', dealFrom)
  if (dealTo) dealExportParams.set('to', dealTo)
  const dealExportHref = `/api/deals/export${dealExportParams.toString() ? `?${dealExportParams}` : ''}`

  const contactExportParams = new URLSearchParams()
  if (contactTagFilter) contactExportParams.set('tagId', contactTagFilter)
  if (contactFrom) contactExportParams.set('from', contactFrom)
  if (contactTo) contactExportParams.set('to', contactTo)
  const contactExportHref = `/api/contacts/export${contactExportParams.toString() ? `?${contactExportParams}` : ''}`

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('importExport.title')}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t('importExport.desc')}</p>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-border p-4">
          <p className="text-sm font-semibold">{t('importExport.contacts')}</p>
          {tags.length > 0 && (
            <select value={contactTagFilter} onChange={(e) => setContactTagFilter(e.target.value)} className="mt-3 h-8 w-full rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
              <option value="">{t('deals.anyTag')}</option>
              {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
            </select>
          )}
          <div className="mt-2 flex gap-2">
            <input type="date" value={contactFrom} onChange={(e) => setContactFrom(e.target.value)} className="h-8 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary" />
            <input type="date" value={contactTo} onChange={(e) => setContactTo(e.target.value)} className="h-8 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary" />
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setImporting('contacts')} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold transition hover:bg-muted">
              <Upload className="size-3.5" />{t('importExport.import')}
            </button>
            <a href={contactExportHref} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold transition hover:bg-muted">
              <Download className="size-3.5" />{t('importExport.export')}
            </a>
          </div>
        </div>
        <div className="rounded-2xl border border-border p-4">
          <p className="text-sm font-semibold">{t('importExport.deals')}</p>
          <div className="mt-3 flex flex-col gap-2">
            {stages.length > 0 && (
              <select value={dealStageFilter} onChange={(e) => setDealStageFilter(e.target.value)} className="h-8 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                <option value="">{t('deals.anyStage')}</option>
                {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            {members.length > 0 && (
              <select value={dealAssigneeFilter} onChange={(e) => setDealAssigneeFilter(e.target.value)} className="h-8 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                <option value="">{t('deals.anyAssignee')}</option>
                <option value="none">{t('deals.noAssignee')}</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
              </select>
            )}
            {tags.length > 0 && (
              <select value={dealTagFilter} onChange={(e) => setDealTagFilter(e.target.value)} className="h-8 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                <option value="">{t('deals.anyTag')}</option>
                {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
              </select>
            )}
            <div className="flex gap-2">
              <input type="date" value={dealFrom} onChange={(e) => setDealFrom(e.target.value)} className="h-8 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary" />
              <input type="date" value={dealTo} onChange={(e) => setDealTo(e.target.value)} className="h-8 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary" />
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setImporting('deals')} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold transition hover:bg-muted">
              <Upload className="size-3.5" />{t('importExport.import')}
            </button>
            <a href={dealExportHref} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold transition hover:bg-muted">
              <Download className="size-3.5" />{t('importExport.export')}
            </a>
          </div>
        </div>
      </div>

      {importing === 'contacts' && (
        <ImportModal
          kind="contacts"
          fields={CONTACT_FIELDS}
          endpoint="/api/contacts/import"
          onClose={() => setImporting(null)}
          onDone={() => {}}
        />
      )}
      {importing === 'deals' && (
        <ImportModal
          kind="deals"
          fields={dealFields}
          stages={stages}
          members={members}
          endpoint="/api/deals/import"
          onClose={() => setImporting(null)}
          onDone={() => {}}
        />
      )}
    </div>
  )
}
