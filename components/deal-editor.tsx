'use client'

import { useEscapeClose } from '@/components/escape-close'
import { DealItems } from '@/components/deal-items'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { lossReasons, paymentMethods, deliveryMethods, money } from '@/lib/deal-constants'
import { TasksPanel } from '@/components/tasks-panel'
import { DealNotesPanel } from '@/components/deal-notes-panel'
import { TagPicker, TagT } from '@/components/tag-picker'
import { CustomFieldsSection } from '@/components/custom-fields-section'
import { DealHistoryPanel } from '@/components/deal-history-panel'
import { AiFillPanel } from '@/components/ai-fill-panel'
import { markSelfAction } from '@/lib/notify-bus'
import { useLocale } from '@/lib/i18n/context'
import { phoneLabel } from '@/lib/phone'

type CustomValue = { fieldId: string; value: string | null }
type Stage = { id: string; name: string; isWon: boolean; isLost: boolean; pipelineId?: string }

type Deal = {
  id: string
  title: string
  code: string
  stageId: string
  pipelineStage: Stage
  chatStatus: string
  budget: number | null
  paid?: number | null
  contact: { id: string; name: string | null; waId: string }
  assignee: { id: string; name: string | null; email: string } | null
  lossReason: string | null
  preorderAt: string | null
  paymentMethod: string | null
  deliveryAddress: string | null
  deliveryMethod: string | null
  source: string | null
  channel: string | null
  customValues: CustomValue[]
  tags: TagT[]
}

type Member = { id: string; email: string; name: string | null }

// Карточка сделки — один и тот же редактор используется и на канбане, и
// прямо из чата ("Открыть карточку" рядом с контактом), чтобы не дублировать логику.
export function DealEditor({ dealId, canDelete, onClose, onChanged }: { dealId: string; canDelete?: boolean; onClose: () => void; onChanged?: () => void }) {
  const { t, tr, locale } = useLocale()
  const LOSS_REASONS = lossReasons(t)
  const PAYMENT_METHODS = paymentMethods(t)
  const DELIVERY_METHODS = deliveryMethods(t)
  const [deal, setDeal] = useState<Deal | null>(null)
  const [stages, setStages] = useState<Stage[]>([])
  const [pipelines, setPipelines] = useState<{ id: string; name: string }[]>([])
  const [members, setMembers] = useState<Member[]>([])

  async function load() {
    const [dealRes, stagesRes, teamRes] = await Promise.all([
      fetch(`/api/deals/${dealId}`),
      fetch('/api/stages'),
      fetch('/api/team'),
    ])
    if (dealRes.ok) setDeal((await dealRes.json()).deal)
    if (stagesRes.ok) {
      const d = await stagesRes.json()
      setStages(d.stages)
      setPipelines(d.pipelines ?? [])
    }
    if (teamRes.ok) setMembers((await teamRes.json()).users)
  }

  useEffect(() => { load() }, [dealId])

  // Esc закрывает карточку (если фокус не в раскрытом списке выбора).
  useEscapeClose(onClose)

  async function patchDeal(data: Record<string, unknown>) {
    setDeal((prev) => (prev ? { ...prev, ...data } as Deal : prev))
    const res = await fetch(`/api/deals/${dealId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    // Этап с обязательными полями: сервер говорит, что заполнить.
    if (!res.ok) {
      const json = await res.json().catch(() => ({}))
      if (json.message) alert(json.message)
    }
    if ('assigneeId' in data) markSelfAction()
    load()
    onChanged?.()
  }

  async function setCustomValue(fieldId: string, value: string) {
    await fetch(`/api/deals/${dealId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customValues: [{ fieldId, value }] }),
    })
    load()
  }

  const currentPipelineId = stages.find((s) => s.id === deal?.stageId)?.pipelineId ?? deal?.pipelineStage?.pipelineId

  if (!deal) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
        <div className="rounded-[28px] border border-border bg-card p-6 text-sm text-muted-foreground" onClick={(e) => e.stopPropagation()}>{t('app.loading')}</div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-[28px] border border-border bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold">{deal.title}</h3>
            <p className="text-xs text-muted-foreground">{phoneLabel(deal.contact.waId)} · <span className="font-mono">{deal.code}</span></p>
          </div>
          <button onClick={onClose} aria-label={t('common.close')} title={t('common.close')} className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
        </div>

        <div className="flex flex-col gap-4 text-sm">
          <TagPicker tags={deal.tags} endpoint={`/api/deals/${dealId}/tags`} onChanged={load} />

          <AiFillPanel dealId={dealId} onApplied={() => { load(); onChanged?.() }} />

          {/* Воронка — отдельно от этапа: в «Этап» только этапы текущей воронки, перенос в другую — явным выбором. */}
          {pipelines.length > 1 && (
            <Field label={tr("Воронка")}>
              <select
                value={currentPipelineId ?? ''}
                onChange={(e) => {
                  const target = stages.find((s) => s.pipelineId === e.target.value && !s.isWon && !s.isLost) ?? stages.find((s) => s.pipelineId === e.target.value)
                  const name = pipelines.find((p) => p.id === e.target.value)?.name ?? ''
                  if (target && confirm(tr("Перенести сделку в воронку «{0}», этап «{1}»?", name, target.name))) patchDeal({ stageId: target.id })
                }}
                className={sel}
              >
                {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
          )}

          <Field label={t('dealEditor.stage')}>
            <select value={deal.stageId} onChange={(e) => patchDeal({ stageId: e.target.value })} className={sel}>
              {stages.filter((s) => !currentPipelineId || s.pipelineId === currentPipelineId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>

          <Field label={t('dealEditor.assignee')}>
            <select value={deal.assignee?.id ?? ''} onChange={(e) => patchDeal({ assigneeId: e.target.value || null })} className={sel}>
              <option value="">{t('taskEditor.notAssigned')}</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
            </select>
          </Field>

          <Field label={t('dealEditor.chatStatus')}>
            <select value={deal.chatStatus} onChange={(e) => patchDeal({ chatStatus: e.target.value })} className={sel}>
              <option value="IN_PROGRESS">{t('inbox.status.inProgress')}</option>
              <option value="WAITING_CLIENT">{t('dealEditor.statusWaitingClient')}</option>
              <option value="PAUSED">{t('inbox.status.paused')}</option>
              <option value="CLOSED">{t('inbox.status.closed')}</option>
              <option value="ARCHIVED">{t('inbox.status.archived')}</option>
            </select>
          </Field>

          <Field label={tr("Товары и услуги")}>
            <DealItems dealId={dealId} onBudget={(budget) => { setDeal((prev) => (prev ? { ...prev, budget } : prev)); onChanged?.() }} />
          </Field>

          <Field label={t('dealEditor.budget')}>
            <input key={`budget-${deal.budget ?? 'none'}`} type="number" min={0} step={1} inputMode="numeric" defaultValue={deal.budget ?? ''} onBlur={(e) => patchDeal({ budget: e.target.value ? Number(e.target.value) : null })} className={inp} />
            {/* Оплачено и долг — из модуля оплат (подтверждённые оплаты минус возвраты). */}
            {!!deal.budget && deal.budget > 0 && (deal.paid ?? 0) > 0 && (
              (deal.paid ?? 0) >= deal.budget
                ? <p className="mt-1 text-xs font-semibold text-emerald-700">{tr('Оплачено полностью')} · {money(deal.paid ?? 0, locale)}</p>
                : <p className="mt-1 text-xs font-semibold text-red-600">{tr('Оплачено {0} из {1}', money(deal.paid ?? 0, locale) ?? '0', money(deal.budget, locale) ?? '')} · {tr('Долг {0}', money(deal.budget - (deal.paid ?? 0), locale) ?? '')}</p>
            )}
          </Field>

          {deal.pipelineStage?.isLost && (
            <Field label={t('dealEditor.lossReason')}>
              <select value={deal.lossReason ?? ''} onChange={(e) => patchDeal({ lossReason: e.target.value || null })} className={sel}>
                <option value="">{t('dealEditor.notSpecified')}</option>
                {LOSS_REASONS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </Field>
          )}

          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('dealEditor.aboutDeal')}</p>
          <Field label={t('dealEditor.preorderDate')}>
            <input key={`preorder-${deal.preorderAt ?? ''}`} type="datetime-local" defaultValue={deal.preorderAt ? deal.preorderAt.slice(0, 16) : ''} onBlur={(e) => patchDeal({ preorderAt: e.target.value || null })} className={inp} />
          </Field>
          <Field label={t('dealEditor.paymentMethod')}>
            <select value={deal.paymentMethod ?? ''} onChange={(e) => patchDeal({ paymentMethod: e.target.value || null })} className={sel}>
              <option value="">{t('dealEditor.notSpecified')}</option>
              {PAYMENT_METHODS.filter((p) => !p.legacy || deal.paymentMethod === p.key).map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
          </Field>

          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('dealEditor.logistics')}</p>
          <Field label={t('dealEditor.deliveryAddress')}>
            <input key={`address-${deal.deliveryAddress ?? ''}`} defaultValue={deal.deliveryAddress ?? ''} onBlur={(e) => patchDeal({ deliveryAddress: e.target.value || null })} className={inp} />
          </Field>
          <Field label={t('dealEditor.deliveryMethod')}>
            <select value={deal.deliveryMethod ?? ''} onChange={(e) => patchDeal({ deliveryMethod: e.target.value || null })} className={sel}>
              <option value="">{t('dealEditor.notSpecified')}</option>
              {DELIVERY_METHODS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
            </select>
          </Field>

          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('dealEditor.analytics')}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('dealEditor.source')}><input defaultValue={deal.source ?? ''} onBlur={(e) => patchDeal({ source: e.target.value || null })} className={inp} /></Field>
            <Field label={t('dealEditor.channel')}><input defaultValue={deal.channel ?? ''} onBlur={(e) => patchDeal({ channel: e.target.value || null })} className={inp} /></Field>
          </div>

          <CustomFieldsSection kind="deal" values={deal.customValues} onValueChange={setCustomValue} pipelineId={currentPipelineId} />

          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('dealEditor.notes')}</p>
          <DealNotesPanel dealId={dealId} />

          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('app.tabs.tasks')}</p>
          <TasksPanel dealId={dealId} canDelete={canDelete} />

          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('dealHistory.title')}</p>
          <DealHistoryPanel dealId={dealId} stages={stages} members={members} />
        </div>
      </div>
    </div>
  )
}

const inp = 'h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30'
const sel = inp

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-1 flex-col gap-1.5"><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}</label>
}
