'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { money } from '@/lib/deal-constants'
import { TagPicker, TagT } from '@/components/tag-picker'
import { CustomFieldsSection } from '@/components/custom-fields-section'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'
import { phoneLabel } from '@/lib/phone'

type DealRow = {
  id: string
  title: string
  code: string
  budget: number | null
  pipelineStage: { name: string; isWon: boolean; isLost: boolean }
  assignee: { name: string | null; email: string } | null
  createdAt: string
}

type CustomValue = { fieldId: string; value: string | null }

type Contact = {
  id: string
  name: string | null
  code: string
  waId: string
  purchaseCount: number
  loyaltyScore: number
  lastDealAt: string | null
  lastDealBudget: number | null
  deals: DealRow[]
  tags: TagT[]
  customValues: CustomValue[]
}

export function ContactEditor({ contactId, onClose }: { contactId: string; onClose: () => void }) {
  const { t, locale, tr } = useLocale()
  const [contact, setContact] = useState<Contact | null>(null)
  const [name, setName] = useState('')

  function load() {
    fetch(`/api/contacts/${contactId}`).then((r) => r.ok && r.json()).then((data) => {
      if (data?.contact) { setContact(data.contact); setName(data.contact.name ?? '') }
    })
  }

  useEffect(load, [contactId])

  async function saveName() {
    await fetch(`/api/contacts/${contactId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })
  }

  async function setCustomValue(fieldId: string, value: string) {
    await fetch(`/api/contacts/${contactId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customValues: [{ fieldId, value }] }),
    })
    load()
  }

  if (!contact) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
        <div className="rounded-[28px] border border-border bg-card p-6 text-sm text-muted-foreground" onClick={(e) => e.stopPropagation()}>{t('app.loading')}</div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-[28px] border border-border bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold">{t('contactEditor.title')}</h3>
            <p className="mt-0.5 font-mono text-xs text-muted-foreground">{contact.code}</p>
          </div>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
        </div>

        <div className="flex flex-col gap-4 text-sm">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t('contactEditor.name')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName} className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
          </label>
          <div>
            <span className="text-xs font-medium text-muted-foreground">{t('contactEditor.phone')}</span>
            <p className="mt-1 font-medium">{phoneLabel(contact.waId)}</p>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{t('contactEditor.tags')}</span>
            <TagPicker tags={contact.tags} endpoint={`/api/contacts/${contactId}/tags`} onChanged={load} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{t('contactEditor.purchases')}</p>
              <p className="font-display text-xl font-semibold tabular-nums">{contact.purchaseCount}</p>
            </div>
            <div className="rounded-xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{t('contactEditor.loyalty')}</p>
              <p className="font-display text-xl font-semibold tabular-nums">{contact.loyaltyScore}</p>
            </div>
          </div>
          {contact.lastDealAt && (
            <p className="text-xs text-muted-foreground">
              {t('contactEditor.lastDeal', { date: new Date(contact.lastDealAt).toLocaleDateString(INTL_LOCALE[locale]) })}{contact.lastDealBudget != null ? ` · ${money(contact.lastDealBudget, locale)}` : ''}
            </p>
          )}

          <CustomFieldsSection kind="contact" values={contact.customValues} onValueChange={setCustomValue} />

          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('contactEditor.dealHistory')}</p>
          <div className="flex flex-col gap-2">
            {contact.deals.length === 0 && <p className="text-sm text-muted-foreground">{t('contactEditor.noDeals')}</p>}
            {contact.deals.map((d) => (
              <div key={d.id} className="rounded-xl border border-border px-3 py-2">
                <div className="flex items-center justify-between">
                  <p className="font-medium">{d.title}</p>
                  {d.budget != null && <span className="text-xs font-semibold text-primary">{money(d.budget, locale)}</span>}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{d.pipelineStage.name}{d.assignee ? ` · ${d.assignee.name || d.assignee.email}` : ''}</p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground/70">{d.code}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
