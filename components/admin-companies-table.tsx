'use client'

import { useState } from 'react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'
import { ADDONS, type AddonKey } from '@/lib/billing-catalog'

type Company = {
  id: string
  name: string
  code: string
  slug: string
  plan: string
  planUpdatedAt: string | null
  billingMode: 'LEGACY' | 'BASKET'
  trialEndsAt: string | null
  paidUntil: string | null
  paidSeats: number
  addons: string[]
  createdAt: string
  _count: { users: number; whatsappAccounts: number; deals: number }
}

function planLabels(t: (key: string) => string): Record<string, string> {
  return {
    TRIAL: t('admin.planTrial'),
    START: t('admin.planStart'),
    BUSINESS: t('admin.planBusiness'),
    PRO: t('admin.planPro'),
    ENTERPRISE: 'Enterprise',
  }
}

export function AdminCompaniesTable({ companies: initial }: { companies: Company[] }) {
  const { t, locale } = useLocale()
  const PLAN_LABELS = planLabels(t)
  const [companies, setCompanies] = useState(initial)

  async function setPlan(id: string, plan: string) {
    setCompanies((prev) => prev.map((c) => (c.id === id ? { ...c, plan } : c)))
    await fetch(`/api/admin/companies/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan }) })
  }

  // Корзина: изменение сразу уходит на сервер; в таблице обновляем только присланные поля.
  async function saveBilling(id: string, patch: Partial<Pick<Company, 'billingMode' | 'trialEndsAt' | 'paidUntil' | 'paidSeats' | 'addons'>>) {
    setCompanies((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
    await fetch(`/api/admin/companies/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
  }
  const dateValue = (iso: string | null) => (iso ? iso.slice(0, 10) : '')
  // Срок выставляем на конец выбранного дня (по Алматы).
  const toIso = (day: string) => (day ? new Date(`${day}T23:59:59+05:00`).toISOString() : null)

  return (
    <div className="overflow-x-auto rounded-[28px] border border-border bg-card">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
            <th className="p-4">{t('admin.company')}</th>
            <th className="p-4">{t('admin.plan')}</th>
            <th className="p-4">Корзина</th>
            <th className="p-4">{t('admin.employees')}</th>
            <th className="p-4">{t('admin.numbers')}</th>
            <th className="p-4">{t('admin.deals')}</th>
            <th className="p-4">{t('admin.registration')}</th>
          </tr>
        </thead>
        <tbody>
          {companies.map((c) => (
            <tr key={c.id} className="border-b border-border last:border-0">
              <td className="p-4">
                <p className="font-medium">{c.name} <span className="font-mono text-xs font-normal text-muted-foreground">{c.code}</span></p>
                <p className="text-xs text-muted-foreground">{c.slug}</p>
              </td>
              <td className="p-4">
                <select
                  value={c.plan}
                  onChange={(e) => setPlan(c.id, e.target.value)}
                  className="h-9 rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-primary"
                >
                  {Object.entries(PLAN_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </td>
              <td className="p-4">
                <div className="flex min-w-[250px] flex-col gap-2 text-xs">
                  <select value={c.billingMode} onChange={(e) => saveBilling(c.id, { billingMode: e.target.value as 'LEGACY' | 'BASKET' })} className="h-8 rounded-lg border border-border bg-background px-2 outline-none focus:border-primary">
                    <option value="LEGACY">Старый режим (без лимитов)</option>
                    <option value="BASKET">Корзина</option>
                  </select>
                  {c.billingMode === 'BASKET' && (
                    <>
                      <label className="flex items-center justify-between gap-2">Пробный до<input type="date" value={dateValue(c.trialEndsAt)} onChange={(e) => saveBilling(c.id, { trialEndsAt: toIso(e.target.value) })} className="h-8 rounded-lg border border-border bg-background px-2" /></label>
                      <label className="flex items-center justify-between gap-2">Оплачено до<input type="date" value={dateValue(c.paidUntil)} onChange={(e) => saveBilling(c.id, { paidUntil: toIso(e.target.value) })} className="h-8 rounded-lg border border-border bg-background px-2" /></label>
                      <label className="flex items-center justify-between gap-2">Мест<input type="number" min={1} value={c.paidSeats} onChange={(e) => Number(e.target.value) >= 1 && saveBilling(c.id, { paidSeats: Number(e.target.value) })} className="h-8 w-20 rounded-lg border border-border bg-background px-2" /></label>
                      <details>
                        <summary className="cursor-pointer text-muted-foreground">Опции ({c.addons.length})</summary>
                        <div className="mt-1 flex flex-col gap-1">
                          {(Object.keys(ADDONS) as AddonKey[]).map((k) => (
                            <label key={k} className="flex items-center gap-2">
                              <input type="checkbox" checked={c.addons.includes(k)} onChange={(e) => saveBilling(c.id, { addons: e.target.checked ? [...c.addons, k] : c.addons.filter((a) => a !== k) })} />
                              {ADDONS[k].name}
                            </label>
                          ))}
                        </div>
                      </details>
                    </>
                  )}
                </div>
              </td>
              <td className="p-4 tabular-nums">{c._count.users}</td>
              <td className="p-4 tabular-nums">{c._count.whatsappAccounts}</td>
              <td className="p-4 tabular-nums">{c._count.deals}</td>
              <td className="p-4 text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleDateString(INTL_LOCALE[locale])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
