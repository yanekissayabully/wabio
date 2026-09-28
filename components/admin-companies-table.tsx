'use client'

import { useState } from 'react'
import { useLocale } from '@/lib/i18n/context'

type Company = {
  id: string
  name: string
  code: string
  slug: string
  plan: string
  planUpdatedAt: string | null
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

  return (
    <div className="overflow-x-auto rounded-[28px] border border-border bg-card">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
            <th className="p-4">{t('admin.company')}</th>
            <th className="p-4">{t('admin.plan')}</th>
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
              <td className="p-4 tabular-nums">{c._count.users}</td>
              <td className="p-4 tabular-nums">{c._count.whatsappAccounts}</td>
              <td className="p-4 tabular-nums">{c._count.deals}</td>
              <td className="p-4 text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleDateString(locale === 'kk' ? 'kk-KZ' : 'ru-RU')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
