'use client'

import { useEffect, useState } from 'react'
import { useLocale } from '@/lib/i18n/context'

type Rule = {
  enabled: boolean
  useSchedule: boolean
  method: 'NONE' | 'WORKLOAD' | 'PERCENTAGE'
}
type Member = { id: string; name: string | null; email: string; distributionWeight: number }

function methods(t: (key: string) => string): { key: Rule['method']; label: string; hint: string }[] {
  return [
    { key: 'NONE', label: t('distribution.methodQueue'), hint: t('distribution.methodQueueHint') },
    { key: 'WORKLOAD', label: t('distribution.methodWorkload'), hint: t('distribution.methodWorkloadHint') },
    { key: 'PERCENTAGE', label: t('distribution.methodPercentage'), hint: t('distribution.methodPercentageHint') },
  ]
}

// Настройка распределения новых сделок — доступна только владельцу/админу.
// Порядок: график — жёсткий фильтр (кто сейчас на смене), затем ОДИН метод
// выбирает среди отфильтрованных (не смешивание в формулу).
export function DistributionSettings() {
  const { t, tr } = useLocale()
  const METHODS = methods(t)
  const [rule, setRule] = useState<Rule | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [scheduleSlots, setScheduleSlots] = useState<number | null>(null)

  async function load() {
    const [ruleRes, membersRes, scheduleRes] = await Promise.all([fetch('/api/distribution'), fetch('/api/distribution/weights'), fetch('/api/schedule')])
    if (ruleRes.ok) setRule((await ruleRes.json()).rule)
    if (membersRes.ok) setMembers((await membersRes.json()).members)
    if (scheduleRes.ok) setScheduleSlots(((await scheduleRes.json()).schedule ?? []).length)
  }

  useEffect(() => { load() }, [])

  async function update(patch: Partial<Rule>) {
    setRule((prev) => (prev ? { ...prev, ...patch } : prev))
    await fetch('/api/distribution', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
  }

  async function setWeight(userId: string, weight: number) {
    setMembers((prev) => prev.map((m) => (m.id === userId ? { ...m, distributionWeight: weight } : m)))
    await fetch('/api/distribution/weights', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, weight }) })
  }

  if (!rule) return null
  const totalWeight = members.reduce((s, m) => s + m.distributionWeight, 0)

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-semibold">{t('distribution.title')}</h3>
        <label className="flex items-center gap-2 text-xs font-semibold">
          <input type="checkbox" checked={rule.enabled} onChange={(e) => update({ enabled: e.target.checked })} />
          {t('distribution.enabled')}
        </label>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{t('distribution.desc')}</p>

      <div className={`mt-4 flex flex-col gap-3 text-sm ${!rule.enabled ? 'opacity-40' : ''}`}>
        <label className="flex items-center gap-2">
          <input type="checkbox" disabled={!rule.enabled} checked={rule.useSchedule} onChange={(e) => update({ useSchedule: e.target.checked })} />
          {t('distribution.useSchedule')}
        </label>
        {/* График включён, а смены никому не заполнены — фильтр ничего не делает, сделки идут всем по методу ниже. */}
        {rule.enabled && rule.useSchedule && scheduleSlots === 0 && (
          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{tr('Рабочий график ни у кого не заполнен — фильтр по сменам сейчас не работает, сделки распределяются между всеми сотрудниками. Заполните график в разделе «Команда».')}</p>
        )}

        <div className="mt-2 flex flex-col gap-2">
          {METHODS.map((m) => (
            <label key={m.key} className="flex items-start gap-2 rounded-xl border border-border p-3">
              <input type="radio" name="method" disabled={!rule.enabled} checked={rule.method === m.key} onChange={() => update({ method: m.key })} className="mt-0.5" />
              <span>
                <span className="block font-medium">{m.label}</span>
                <span className="block text-xs text-muted-foreground">{m.hint}</span>
              </span>
            </label>
          ))}
        </div>

        {rule.method === 'PERCENTAGE' && (
          <div className="mt-2 rounded-xl border border-dashed border-border p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('distribution.quotas')}</p>
            <div className="flex flex-col gap-2">
              {members.map((m) => (
                <div key={m.id} className="flex items-center gap-2">
                  <span className="flex-1 truncate">{m.name || m.email}</span>
                  <input
                    type="number" min={0} max={100}
                    value={m.distributionWeight}
                    onChange={(e) => setWeight(m.id, Number(e.target.value))}
                    className="h-8 w-16 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
              ))}
            </div>
            <p className={`mt-2 text-[11px] ${totalWeight === 100 ? 'text-primary' : 'text-muted-foreground'}`}>
              {t('distribution.sum', { total: totalWeight })} {totalWeight !== 100 && t('distribution.sumHint')}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
