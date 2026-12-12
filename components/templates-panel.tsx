'use client'

import { labelStages } from '@/lib/stage-labels'
import { useEffect, useMemo, useState } from 'react'
import { TemplatePackPicker } from '@/components/template-pack-picker'
import { Plus, Send, X, Search, History } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { extractTemplateVariables, guessSourceForLabel, type BroadcastVarBinding } from '@/lib/templates'
import { phoneMatches } from '@/lib/phone'
import { BroadcastHistoryModal } from '@/components/broadcast-history-modal'

type Template = { id: string; name: string; displayName: string | null; language: string; category: string; status: string; body: string | null; variableLabels: string[]; displayPhoneNumber: string }
type TagRow = { id: string; name: string; color: string }
type ContactRow = { id: string; name: string | null; waId: string; tags: TagRow[]; stageId: string | null; assigneeId: string | null; dealCreatedAt: string | null }
type Account = { id: string; displayPhoneNumber: string }
type FieldRow = { id: string; name: string }
type StageRow = { id: string; name: string }
type MemberRow = { id: string; name: string | null; email: string }

function statusLabels(t: (key: string) => string): Record<string, { text: string; cls: string }> {
  return {
    PENDING: { text: t('templates.statusPending'), cls: 'bg-amber-500/15 text-amber-600' },
    APPROVED: { text: t('templates.statusApproved'), cls: 'bg-primary/15 text-primary' },
    REJECTED: { text: t('templates.statusRejected'), cls: 'bg-red-500/15 text-red-600' },
    PAUSED: { text: t('templates.statusPaused'), cls: 'bg-muted text-muted-foreground' },
  }
}

// whatsappAccounts — все подключённые номера компании. Шаблон и рассылка
// привязаны к конкретному номеру (Meta одобряет шаблон отдельно на каждый
// WABA), поэтому при создании шаблона номер нужно выбирать явно — раньше
// молча брался первый попавшийся, что и путало, с какого номера шлётся рассылка.
export function TemplatesPanel({ whatsappAccounts, canManage }: { whatsappAccounts: Account[]; canManage: boolean }) {
  const { t, tr } = useLocale()
  const statusLabel = statusLabels(t)
  const [templates, setTemplates] = useState<Template[]>([])
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [packOpen, setPackOpen] = useState(false)
  const [accountId, setAccountId] = useState(whatsappAccounts[0]?.id ?? '')
  const [displayName, setDisplayName] = useState('')
  const [language, setLanguage] = useState('ru')
  const [category, setCategory] = useState('UTILITY')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')

  const [broadcastTemplate, setBroadcastTemplate] = useState<Template | null>(null)
  const [broadcastBindings, setBroadcastBindings] = useState<BroadcastVarBinding[]>([])
  const [contactFields, setContactFields] = useState<FieldRow[]>([])
  const [dealFields, setDealFields] = useState<FieldRow[]>([])
  const [contacts, setContacts] = useState<ContactRow[]>([])
  const [stages, setStages] = useState<StageRow[]>([])
  const [members, setMembers] = useState<MemberRow[]>([])
  const [allTags, setAllTags] = useState<TagRow[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [broadcasting, setBroadcasting] = useState(false)
  const [broadcastResult, setBroadcastResult] = useState('')
  const [broadcastResultId, setBroadcastResultId] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyInitialId, setHistoryInitialId] = useState('')

  // Фильтры аудитории рассылки — по тегу/этапу/ответственному (переиспользует
  // те же измерения, что уже есть на доске сделок) + текстовый поиск.
  const [recipientSearch, setRecipientSearch] = useState('')
  const [recipientTagFilter, setRecipientTagFilter] = useState('')
  const [recipientStageFilter, setRecipientStageFilter] = useState('')
  const [recipientAssigneeFilter, setRecipientAssigneeFilter] = useState('')
  const [recipientDealFrom, setRecipientDealFrom] = useState('')
  const [recipientDealTo, setRecipientDealTo] = useState('')

  async function load() {
    const res = await fetch('/api/templates')
    if (res.ok) setTemplates((await res.json()).templates)
  }

  useEffect(() => { load() }, [])

  // Раньше при большом числе шаблонов найти нужный можно было только
  // пролистыванием — добавил простой текстовый фильтр по имени.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return templates
    return templates.filter((tpl) => (tpl.displayName || tpl.name).toLowerCase().includes(q))
  }, [templates, search])

  async function create() {
    if (!accountId) {
      setMessage(t('templates.needNumber'))
      return
    }
    setSending(true)
    setMessage('')
    try {
      const res = await fetch('/api/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsappAccountId: accountId, displayName, language, category, text }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setMessage(tr(json.message || json.error) || t('templates.createFailed'))
        return
      }
      setDisplayName(''); setText(''); setOpen(false)
      load()
    } catch {
      setMessage(t('inbox.networkError'))
    } finally {
      setSending(false)
    }
  }

  async function openBroadcast(tpl: Template) {
    setBroadcastTemplate(tpl)
    const numbers = extractTemplateVariables(tpl.body)
    const labels = tpl.variableLabels ?? []
    // По подписи переменной ({{Имя}}, {{Номер}}) сразу предлагаем разумный
    // источник персонализации — менеджеру останется только проверить,
    // а не настраивать каждую рассылку с нуля.
    setBroadcastBindings(numbers.map((_, i) => {
      const guessed = labels[i] ? guessSourceForLabel(labels[i]) : 'fixed'
      return guessed === 'fixed' ? { mode: 'fixed', value: '' } : { mode: guessed }
    }))
    setSelected(new Set())
    setBroadcastResult('')
    setBroadcastResultId('')
    setRecipientSearch(''); setRecipientTagFilter(''); setRecipientStageFilter(''); setRecipientAssigneeFilter('')
    setRecipientDealFrom(''); setRecipientDealTo('')
    const [cRes, fRes, dRes, sRes, mRes, tRes] = await Promise.all([
      fetch('/api/contacts'), fetch('/api/contact-fields'), fetch('/api/deal-fields'),
      fetch('/api/stages'), fetch('/api/team'), fetch('/api/tags'),
    ])
    if (cRes.ok) setContacts((await cRes.json()).contacts)
    if (fRes.ok) setContactFields((await fRes.json()).fields)
    if (dRes.ok) setDealFields((await dRes.json()).fields)
    if (sRes.ok) { const sj = await sRes.json(); setStages(labelStages(sj.stages, sj.pipelines)) }
    if (mRes.ok) setMembers((await mRes.json()).users)
    if (tRes.ok) setAllTags((await tRes.json()).tags)
  }

  const filteredContacts = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase()
    const fromTs = recipientDealFrom ? new Date(recipientDealFrom).getTime() : null
    const toTs = recipientDealTo ? new Date(recipientDealTo).getTime() + 24 * 60 * 60 * 1000 : null // включительно весь день "до"
    return contacts.filter((c) => {
      // Рассылка идёт шаблонами WhatsApp — Instagram-контакты в выбор не попадают.
      if (((c as { channel?: string }).channel ?? 'WHATSAPP') !== 'WHATSAPP') return false
      if (recipientTagFilter && !c.tags.some((tag) => tag.id === recipientTagFilter)) return false
      if (recipientStageFilter && c.stageId !== recipientStageFilter) return false
      if (recipientAssigneeFilter && c.assigneeId !== (recipientAssigneeFilter === 'none' ? null : recipientAssigneeFilter)) return false
      if (fromTs !== null || toTs !== null) {
        const dealTs = c.dealCreatedAt ? new Date(c.dealCreatedAt).getTime() : null
        if (dealTs === null) return false
        if (fromTs !== null && dealTs < fromTs) return false
        if (toTs !== null && dealTs >= toTs) return false
      }
      if (q && !((c.name ?? '').toLowerCase().includes(q) || phoneMatches(c.waId, q))) return false
      return true
    })
  }, [contacts, recipientSearch, recipientTagFilter, recipientStageFilter, recipientAssigneeFilter, recipientDealFrom, recipientDealTo])

  const allFilteredSelected = filteredContacts.length > 0 && filteredContacts.every((c) => selected.has(c.id))

  function toggleSelectAllFiltered() {
    setSelected((prev) => {
      if (allFilteredSelected) {
        const next = new Set(prev)
        filteredContacts.forEach((c) => next.delete(c.id))
        return next
      }
      return new Set([...prev, ...filteredContacts.map((c) => c.id)])
    })
  }

  function bindingSelectValue(b?: BroadcastVarBinding): string {
    if (!b) return 'fixed'
    if (b.mode === 'contactField' || b.mode === 'dealField') return `${b.mode}:${b.fieldId}`
    return b.mode
  }

  function updateBindingMode(i: number, raw: string) {
    setBroadcastBindings((prev) => prev.map((b, j) => {
      if (j !== i) return b
      if (raw === 'fixed') return { mode: 'fixed', value: '' }
      if (raw === 'contactName') return { mode: 'contactName' }
      if (raw === 'contactPhone') return { mode: 'contactPhone' }
      const [mode, fieldId] = raw.split(':')
      return { mode: mode as 'contactField' | 'dealField', fieldId }
    }))
  }

  function updateBindingValue(i: number, value: string) {
    setBroadcastBindings((prev) => prev.map((b, j) => (j === i && b.mode === 'fixed' ? { mode: 'fixed', value } : b)))
  }

  function toggleContact(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  async function sendBroadcast() {
    if (!broadcastTemplate || selected.size === 0) return
    setBroadcasting(true)
    setBroadcastResult('')
    try {
      const res = await fetch('/api/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: broadcastTemplate.id, contactIds: Array.from(selected), variables: broadcastBindings }),
      })
      const json = await res.json()
      if (!res.ok) {
        setBroadcastResult(tr(json.message || json.error) || t('templates.broadcastFailed'))
        return
      }
      const skipped = json.skipped || 0
      setBroadcastResult(
        skipped > 0
          ? t('templates.broadcastResultWithSkipped', { sent: json.sent, failed: json.failed, skipped })
          : t('templates.broadcastResult', { sent: json.sent, failed: json.failed }),
      )
      setBroadcastResultId(json.broadcastId || '')
    } catch {
      setBroadcastResult(t('inbox.networkError'))
    } finally {
      setBroadcasting(false)
    }
  }

  const broadcastVarNumbers = broadcastTemplate ? extractTemplateVariables(broadcastTemplate.body) : []
  const broadcastVarsFilled = broadcastBindings.every((b) => b.mode !== 'fixed' || b.value.trim())

  return (
    <div className="rounded-[28px] border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate font-display text-base font-semibold">{t('templates.title')}</h3>
        <div className="flex shrink-0 items-center gap-1.5">
          <button onClick={() => { setHistoryInitialId(''); setHistoryOpen(true) }} title={t('templates.broadcastHistory')} className="grid size-7 place-items-center rounded-full text-muted-foreground transition hover:bg-muted">
            <History className="size-3.5" />
          </button>
          {canManage && (
            <button onClick={() => { setPackOpen((v) => !v); setOpen(false) }} className={`h-7 rounded-full px-2.5 text-xs font-semibold transition ${packOpen ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary hover:bg-primary/20'}`}>
              {tr('Готовые наборы')}
            </button>
          )}
          {canManage && (
            <button onClick={() => { setOpen((v) => !v); setPackOpen(false) }} title={t('templates.newTemplate')} className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground transition active:scale-[0.95]">
              <Plus className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Где запускать рассылку, на тесте не нашли: она начинается с одобренного шаблона. */}
      <p className="mt-1 text-xs text-muted-foreground">{tr('Рассылка: нажмите «Разослать» у одобренного шаблона и выберите получателей. История — значок часов.')}</p>

      {historyOpen && <BroadcastHistoryModal initialBroadcastId={historyInitialId || undefined} onClose={() => setHistoryOpen(false)} />}

      {packOpen && <TemplatePackPicker whatsappAccounts={whatsappAccounts} onDone={load} />}

      {open && (
        <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-border p-4">
          {whatsappAccounts.length > 1 && (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">{t('templates.sendingNumber')}</span>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary">
                {whatsappAccounts.map((a) => <option key={a.id} value={a.id}>{a.displayPhoneNumber}</option>)}
              </select>
            </label>
          )}
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={t('templates.displayNamePlaceholder')} className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
          <p className="text-[11px] leading-4 text-muted-foreground">{t('templates.displayNameHint')}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary">
              <option value="UTILITY">{t('templates.categoryUtility')}</option>
              <option value="MARKETING">{t('templates.categoryMarketing')}</option>
            </select>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary sm:w-28">
              <option value="ru">{tr("Русский")}</option>
              <option value="en_US">English</option>
              <option value="kk">{tr("Қазақша")}</option>
            </select>
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t('templates.textPlaceholder')} rows={3} className="rounded-lg border border-border bg-background p-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
          <p className="text-[11px] leading-4 text-muted-foreground">{t('templates.variablesHint')}</p>
          {message && <p className="text-xs text-red-600">{message}</p>}
          <button onClick={create} disabled={sending || !displayName || !text} className="h-10 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
            {sending ? t('templates.sendingToModeration') : t('templates.createTemplate')}
          </button>
        </div>
      )}

      {templates.length > 4 && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-border px-3">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('templates.searchPlaceholder')} className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </div>
      )}

      <div className="mt-4 flex flex-col gap-2">
        {filtered.length === 0 && <p className="text-sm text-muted-foreground">{t('templates.none')}</p>}
        {filtered.map((tpl) => (
          <div key={tpl.id} className="rounded-xl border border-border px-4 py-2.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate font-medium">{tpl.displayName || tpl.name}</p>
              <span className="flex shrink-0 items-center gap-1">
                <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-bold tracking-wide text-muted-foreground" title={t('templates.wabaHint')}>WABA</span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusLabel[tpl.status]?.cls ?? 'bg-muted'}`}>{statusLabel[tpl.status]?.text ?? tpl.status}</span>
              </span>
            </div>
            {whatsappAccounts.length > 1 && <p className="mt-0.5 text-[11px] text-muted-foreground">{t('templates.fromNumber', { number: tpl.displayPhoneNumber })}</p>}
            {tpl.body && <p className="mt-1 text-xs text-muted-foreground">{tpl.body}</p>}
            {tpl.variableLabels?.length > 0 && (
              <p className="mt-1 text-[11px] text-muted-foreground">{t('templates.variablesList', { list: tpl.variableLabels.join(', ') })}</p>
            )}
            {tpl.status === 'APPROVED' && (
              <button onClick={() => openBroadcast(tpl)} className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Send className="size-3.5" />{t('templates.broadcast')}
              </button>
            )}
          </div>
        ))}
      </div>

      {broadcastTemplate && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setBroadcastTemplate(null)}>
          <div className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-[28px] border border-border bg-card p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">{t('templates.broadcastTitle', { name: broadcastTemplate.displayName || broadcastTemplate.name })}</h3>
              <button onClick={() => setBroadcastTemplate(null)} className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
            </div>
            {broadcastVarNumbers.length > 0 && (
              <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border p-3">
                <p className="text-xs font-semibold text-muted-foreground">{t('templates.variablesPersonalize')}</p>
                {broadcastVarNumbers.map((n, i) => {
                  const binding = broadcastBindings[i]
                  return (
                    <div key={n} className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-muted-foreground">{broadcastTemplate.variableLabels?.[i] || `{{${n}}}`}</span>
                      <select
                        value={bindingSelectValue(binding)}
                        onChange={(e) => updateBindingMode(i, e.target.value)}
                        className="h-9 rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-primary"
                      >
                        <option value="fixed">{t('templates.sourceFixed')}</option>
                        <option value="contactName">{t('templates.sourceContactName')}</option>
                        <option value="contactPhone">{t('templates.sourceContactPhone')}</option>
                        {contactFields.length > 0 && (
                          <optgroup label={t('templates.sourceContactFieldsGroup')}>
                            {contactFields.map((f) => <option key={f.id} value={`contactField:${f.id}`}>{f.name}</option>)}
                          </optgroup>
                        )}
                        {dealFields.length > 0 && (
                          <optgroup label={t('templates.sourceDealFieldsGroup')}>
                            {dealFields.map((f) => <option key={f.id} value={`dealField:${f.id}`}>{f.name}</option>)}
                          </optgroup>
                        )}
                      </select>
                      {binding?.mode === 'fixed' && (
                        <input
                          value={binding.value}
                          onChange={(e) => updateBindingValue(i, e.target.value)}
                          placeholder={t('quickReplies.variablePlaceholder', { n: String(n) })}
                          className="h-9 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary"
                        />
                      )}
                    </div>
                  )
                })}
                <p className="text-[11px] leading-4 text-muted-foreground">{t('templates.variablesPersonalizeHint')}</p>
              </div>
            )}
            <p className="mb-2 text-xs font-semibold text-muted-foreground">{t('templates.chooseRecipients', { count: filteredContacts.length })}</p>

            {(allTags.length > 0 || stages.length > 0 || members.length > 0) && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={recipientSearch}
                    onChange={(e) => setRecipientSearch(e.target.value)}
                    placeholder={t('templates.recipientSearchPlaceholder')}
                    className="h-8 w-full min-w-[120px] rounded-full border border-border bg-background pl-7 pr-2 text-xs outline-none focus:border-primary"
                  />
                </div>
                {allTags.length > 0 && (
                  <select value={recipientTagFilter} onChange={(e) => setRecipientTagFilter(e.target.value)} className="h-8 rounded-full border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                    <option value="">{t('deals.anyTag')}</option>
                    {allTags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
                  </select>
                )}
                {stages.length > 0 && (
                  <select value={recipientStageFilter} onChange={(e) => setRecipientStageFilter(e.target.value)} className="h-8 rounded-full border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                    <option value="">{t('deals.anyStage')}</option>
                    {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                )}
                {members.length > 0 && (
                  <select value={recipientAssigneeFilter} onChange={(e) => setRecipientAssigneeFilter(e.target.value)} className="h-8 rounded-full border border-border bg-background px-2 text-xs outline-none focus:border-primary">
                    <option value="">{t('deals.anyAssignee')}</option>
                    <option value="none">{t('deals.noAssignee')}</option>
                    {members.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
                  </select>
                )}
                <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  {t('templates.dealCreatedFrom')}
                  <input type="date" value={recipientDealFrom} onChange={(e) => setRecipientDealFrom(e.target.value)} className="h-8 rounded-full border border-border bg-background px-2 text-xs outline-none focus:border-primary" />
                </label>
                <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  {t('templates.dealCreatedTo')}
                  <input type="date" value={recipientDealTo} onChange={(e) => setRecipientDealTo(e.target.value)} className="h-8 rounded-full border border-border bg-background px-2 text-xs outline-none focus:border-primary" />
                </label>
              </div>
            )}

            {filteredContacts.length > 0 && (
              <label className="mb-1 flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted">
                <input type="checkbox" checked={allFilteredSelected} onChange={toggleSelectAllFiltered} />
                {t('templates.selectAllFiltered')}
              </label>
            )}
            <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
              {filteredContacts.map((c) => (
                <label key={c.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                  <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggleContact(c.id)} />
                  {c.name || `+${c.waId}`}
                </label>
              ))}
              {filteredContacts.length === 0 && <p className="text-sm text-muted-foreground">{t('templates.noContacts')}</p>}
            </div>
            {broadcastResult && (
              <p className="mt-3 text-xs text-primary">
                {broadcastResult}
                {broadcastResultId && (
                  <>
                    {' · '}
                    <button onClick={() => { setBroadcastTemplate(null); setHistoryInitialId(broadcastResultId); setHistoryOpen(true) }} className="underline">{t('templates.openReport')}</button>
                  </>
                )}
              </p>
            )}
            <button onClick={sendBroadcast} disabled={broadcasting || selected.size === 0 || !broadcastVarsFilled} className="mt-4 h-10 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
              {broadcasting ? t('templates.sending') : t('templates.sendCount', { count: selected.size })}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
