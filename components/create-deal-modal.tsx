'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useState } from 'react'
import { X, UserPlus, Search } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { phoneLabel, phoneMatches } from '@/lib/phone'
import { markSelfAction } from '@/lib/notify-bus'

type ContactOption = { id: string; name: string | null; waId: string }
type Stage = { id: string; name: string }
type Member = { id: string; name: string | null; email: string }

// Ручное создание сделки — по кнопке "Создать сделку" на доске. Можно выбрать
// уже существующий контакт (кто уже писал в WhatsApp) или завести нового —
// например, узнали номер по телефону/с сайта и хотим завести лида в CRM
// заранее, ещё до первого сообщения в WhatsApp.
export function CreateDealModal({
  stages, members, currentUserId, onClose, onCreated,
}: { stages: Stage[]; members: Member[]; currentUserId: string; onClose: () => void; onCreated: () => void }) {
  const { t, tr } = useLocale()
  const [contacts, setContacts] = useState<ContactOption[]>([])
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [search, setSearch] = useState('')
  const [selectedContactId, setSelectedContactId] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newName, setNewName] = useState('')
  const [title, setTitle] = useState('')
  const [stageId, setStageId] = useState(stages[0]?.id ?? '')
  const [assigneeId, setAssigneeId] = useState(currentUserId)
  const [budget, setBudget] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/contacts').then((r) => (r.ok ? r.json() : null)).then((d) => d && setContacts(d.contacts))
  }, [])

  const filteredContacts = contacts.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (c.name ?? '').toLowerCase().includes(q) || phoneMatches(c.waId, q)
  })

  function pickContact(c: ContactOption) {
    setSelectedContactId(c.id)
    if (!title.trim()) setTitle(c.name || phoneLabel(c.waId))
  }

  async function submit() {
    setError('')
    let contactId = selectedContactId

    if (mode === 'new') {
      const waId = newPhone.replace(/[^0-9]/g, '')
      if (!waId || waId.length < 8) { setError(t('createDeal.errPhoneFormat')); return }
      setSaving(true)
      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ waId, name: newName }),
      })
      const json = await res.json()
      if (!res.ok) { setError(tr(json.message) || t('createDeal.errContactFailed')); setSaving(false); return }
      contactId = json.contact.id
    }

    if (!contactId) { setError(t('createDeal.errNoContact')); return }
    const finalTitle = title.trim() || newName.trim() || (mode === 'new' ? `+${newPhone.replace(/[^0-9]/g, '')}` : '')
    if (!finalTitle) { setError(t('createDeal.errNoTitle')); return }

    setSaving(true)
    const res = await fetch('/api/deals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contactId, title: finalTitle, stageId: stageId || undefined,
        assigneeId: assigneeId || null,
        budget: budget ? Number(budget) : undefined,
      }),
    })
    const json = await res.json()
    setSaving(false)
    if (!res.ok) { setError(tr(json.message) || t('createDeal.errDealFailed')); return }
    markSelfAction() // сделку создал сам — тост «Вам назначена заявка» самому себе не нужен
    onCreated()
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-[28px] border border-border bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold">{t('createDeal.title')}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
        </div>

        <div className="flex flex-col gap-4 text-sm">
          <div>
            <div className="mb-2 inline-flex rounded-full border border-border bg-background p-1">
              {([['existing', t('createDeal.fromContacts')], ['new', t('createDeal.newContact')]] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setMode(key)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${mode === key ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === 'existing' ? (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('createDeal.searchPlaceholder')}
                    className="h-10 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <div className="mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto rounded-lg border border-border p-1.5">
                  {filteredContacts.length === 0 && <p className="p-2 text-xs text-muted-foreground">{t('common.nothingFound')}</p>}
                  {filteredContacts.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => pickContact(c)}
                      className={`rounded-lg px-2.5 py-1.5 text-left text-xs transition ${selectedContactId === c.id ? 'bg-primary/15 font-semibold text-primary' : 'hover:bg-muted'}`}
                    >
                      {c.name || phoneLabel(c.waId)}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-2">
                <input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder={t('createDeal.phonePlaceholder')} className={inp} />
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('createDeal.nameOptionalPlaceholder')} className={inp} />
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><UserPlus className="size-3.5" />{t('createDeal.newContactHint')}</p>
              </div>
            )}
          </div>

          <Field label={t('createDeal.dealTitle')}>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('createDeal.dealTitlePlaceholder')} className={inp} />
          </Field>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Field label={t('dealEditor.stage')}>
              <select value={stageId} onChange={(e) => setStageId(e.target.value)} className={inp}>
                {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label={t('dealEditor.assignee')}>
              <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={inp}>
                <option value="">{t('taskEditor.notAssigned')}</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.id === currentUserId ? t('taskEditor.me') : (m.name || m.email)}</option>)}
              </select>
            </Field>
          </div>

          <Field label={t('createDeal.budgetOptional')}>
            <input type="number" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="0" className={inp} />
          </Field>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <button onClick={submit} disabled={saving} className="h-11 rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
            {saving ? t('createDeal.creating') : t('deals.createDeal')}
          </button>
        </div>
      </div>
    </div>
  )
}

const inp = 'h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-1 flex-col gap-1.5"><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}</label>
}
