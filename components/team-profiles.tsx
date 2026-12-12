'use client'

import { useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Stat = {
  id: string
  name: string | null
  email: string
  role: string
  dealsTotal: number
  dealsOpen: number
  dealsWon: number
  dealsLost: number
  winRate: number | null
  revenueWon: number
  tasksOpen: number
  tasksDone: number
  tasksOverdue: number
}

function roleLabels(t: (key: string) => string): Record<string, string> {
  return { OWNER: t('team.roleOwner'), ADMIN: t('team.roleAdmin'), AGENT: t('team.roleAgent') }
}

// Профиль(и) сотрудников — кол-во сделок, эффективность (win-rate), сумма
// выигранных сделок, задачи. Права видимости решает сервер: Менеджер видит
// только свою карточку, Владелец/Админ — всю команду (лидерборд).
export function TeamProfiles({ currentUserId }: { currentUserId: string }) {
  const { t, tr, locale } = useLocale()
  const ROLE_LABELS = roleLabels(t)
  const [stats, setStats] = useState<Stat[]>([])
  const [isManager, setIsManager] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    fetch('/api/team/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) { setStats(d.stats); setIsManager(d.isManager) } setLoaded(true) })
  }, [])

  const sorted = [...stats].sort((a, b) => b.revenueWon - a.revenueWon || b.dealsWon - a.dealsWon)

  if (!loaded) return null

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{isManager ? t('teamProfiles.myProfile') : t('teamProfiles.team')}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{isManager ? t('teamProfiles.yourDesc') : t('teamProfiles.teamDesc')}</p>

      <div className="mt-4 flex flex-col gap-3">
        {sorted.map((s, i) => (
          <div
            key={s.id}
            className={`rounded-2xl border p-4 transition ${s.id === currentUserId ? 'border-primary bg-primary/5' : 'border-border'}`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {i === 0 && s.dealsWon > 0 && <Trophy className="size-4 text-amber-500" />}
                <p className="font-semibold">{s.name || s.email}{s.id === currentUserId && <span className="ml-1.5 text-xs font-normal text-muted-foreground">({t('team.you')})</span>}</p>
              </div>
              <span className="rounded-full bg-foreground/10 px-2.5 py-1 text-xs font-semibold">{ROLE_LABELS[s.role] ?? s.role}</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Metric label={t('teamProfiles.deals')} value={s.dealsTotal} sub={t('teamProfiles.inWork', { count: s.dealsOpen })} />
              <Metric label={t('teamProfiles.efficiency')} value={s.winRate === null ? '—' : `${s.winRate}%`} sub={`${s.dealsWon}W / ${s.dealsLost}L · ${tr('за всё время')}`} />
              <Metric label={t('teamProfiles.revenueWon')} value={s.revenueWon.toLocaleString(INTL_LOCALE[locale])} sub={`₸ · ${tr('за всё время')}`} />
              <Metric label={t('teamProfiles.tasks')} value={s.tasksOpen} sub={s.tasksOverdue > 0 ? t('teamProfiles.overdue', { count: s.tasksOverdue }) : t('teamProfiles.allOk')} warn={s.tasksOverdue > 0} />
            </div>
          </div>
        ))}
        {sorted.length === 0 && <p className="text-sm text-muted-foreground">{t('teamProfiles.noOne')}</p>}
      </div>
    </div>
  )
}

function Metric({ label, value, sub, warn }: { label: string; value: string | number; sub?: string; warn?: boolean }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      {sub && <p className={`text-[11px] ${warn ? 'font-medium text-red-600' : 'text-muted-foreground'}`}>{sub}</p>}
    </div>
  )
}
