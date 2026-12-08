'use client'

import { useEffect, useMemo, useState } from 'react'
import { BarChart3, MessagesSquare, UserPlus, Clock, Target, Wallet } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Kpi = {
  activeContacts: number; newContacts: number; avgResponseMinutes: number | null
  conversionRate: number | null; revenue: number; dealsCreated: number; dealsWon: number; dealsLost: number
}
type VolumePoint = { date: string; inbound: number; outbound: number }
type FunnelStage = { id: string; name: string; pipeline?: string; count: number; isWon: boolean; isLost: boolean }
type LeaderRow = { id: string; name: string; sent: number; won: number; active: number }
type Summary = { days: number; kpi: Kpi; volume: VolumePoint[]; funnel: FunnelStage[]; leaderboard: LeaderRow[] }

// Цвета серий — тот же принцип, что уже используется в остальном Wabio
// (deals-board.tsx): primary/зелёный = выиграно/наше, red-600 = проиграно.
// Для двух серий на графике сообщений используем primary (исходящие — "мы")
// и синий (входящие — клиенты) — контрастная категориальная пара.
const COLOR_OUTBOUND = 'var(--primary)'
const COLOR_INBOUND = '#2a78d6'

function formatNumber(n: number) {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace('.0', '')}K`
  return String(n)
}
function formatMoney(n: number, locale: 'ru' | 'kk' | 'en') {
  const million = { kk: 'млн ₸', ru: 'М ₸', en: 'M ₸' }[locale]
  const thousand = { kk: 'мың ₸', ru: 'К ₸', en: 'K ₸' }[locale]
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')}${million}`
  if (n >= 1000) return `${Math.round(n / 1000)}${thousand}`
  return `${n} ₸`
}

function StatTile({ icon: Icon, label, value, hint }: { icon: any; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border p-3">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="size-3.5" />
        <span className="text-xs">{label}</span>
      </div>
      <p className="mt-1.5 text-2xl font-semibold">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

// Линейный график объёма сообщений (входящие/исходящие по дням) — SVG вручную,
// без внешней библиотеки: тонкие линии 2px, точки-маркеры на конце, hover
// показывает значения обеих серий в наведённый день (crosshair + тултип).
function VolumeChart({ data }: { data: VolumePoint[] }) {
  const { t, locale } = useLocale()
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const width = 640, height = 200, padL = 32, padR = 8, padT = 12, padB = 20
  const innerW = width - padL - padR, innerH = height - padT - padB

  const max = Math.max(1, ...data.map((d) => Math.max(d.inbound, d.outbound)))
  const niceMax = Math.ceil(max / 5) * 5 || 5
  const x = (i: number) => padL + (data.length > 1 ? (i / (data.length - 1)) * innerW : innerW / 2)
  const y = (v: number) => padT + innerH - (v / niceMax) * innerH

  const pathFor = (key: 'inbound' | 'outbound') => data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${x(i)} ${y(d[key])}`).join(' ')

  function handleMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const relX = ((e.clientX - rect.left) / rect.width) * width
    const idx = Math.round(((relX - padL) / innerW) * (data.length - 1))
    setHoverIdx(Math.max(0, Math.min(data.length - 1, idx)))
  }

  const hovered = hoverIdx !== null ? data[hoverIdx] : null
  const gridSteps = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" onMouseMove={handleMove} onMouseLeave={() => setHoverIdx(null)}>
        {gridSteps.map((s) => (
          <g key={s}>
            <line x1={padL} x2={width - padR} y1={padT + innerH * (1 - s)} y2={padT + innerH * (1 - s)} stroke="var(--border)" strokeWidth={1} />
            <text x={padL - 6} y={padT + innerH * (1 - s) + 3} textAnchor="end" fontSize={9} fill="var(--muted-foreground)">{Math.round(niceMax * s)}</text>
          </g>
        ))}
        <path d={pathFor('inbound')} fill="none" stroke={COLOR_INBOUND} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <path d={pathFor('outbound')} fill="none" stroke={COLOR_OUTBOUND} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hoverIdx !== null && (
          <line x1={x(hoverIdx)} x2={x(hoverIdx)} y1={padT} y2={padT + innerH} stroke="var(--muted-foreground)" strokeWidth={1} strokeDasharray="3 3" />
        )}
        {hoverIdx !== null && (
          <>
            <circle cx={x(hoverIdx)} cy={y(data[hoverIdx].inbound)} r={4} fill={COLOR_INBOUND} stroke="var(--card)" strokeWidth={2} />
            <circle cx={x(hoverIdx)} cy={y(data[hoverIdx].outbound)} r={4} fill={COLOR_OUTBOUND} stroke="var(--card)" strokeWidth={2} />
          </>
        )}
      </svg>
      {hovered && (
        <div className="pointer-events-none absolute top-0 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] shadow-md" style={{ left: `${(x(hoverIdx!) / width) * 100}%`, transform: 'translateX(-50%)' }}>
          <p className="font-semibold text-foreground">{new Date(hovered.date).toLocaleDateString(INTL_LOCALE[locale], { day: 'numeric', month: 'short' })}</p>
          <p style={{ color: COLOR_INBOUND }}>{t('analytics.clients')}: {hovered.inbound}</p>
          <p style={{ color: COLOR_OUTBOUND }}>{t('analytics.us')}: {hovered.outbound}</p>
        </div>
      )}
      <div className="mt-2 flex items-center gap-4 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-3 rounded-full" style={{ background: COLOR_INBOUND }} /> {t('analytics.inboundLegend')}</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-3 rounded-full" style={{ background: COLOR_OUTBOUND }} /> {t('analytics.outboundLegend')}</span>
      </div>
    </div>
  )
}

// Воронка сделок — горизонтальные бары (длинные названия этапов), цвет по
// статусу: выигран/зелёный, проигран/красный, остальные — нейтральный синий.
function FunnelChart({ stages }: { stages: FunnelStage[] }) {
  const { t } = useLocale()
  const max = Math.max(1, ...stages.map((s) => s.count))
  // Несколько воронок — подписываем группы, иначе одноимённые этапы («Новая заявка») не различить.
  const multi = new Set(stages.map((s) => s.pipeline ?? '')).size > 1
  return (
    <div className="flex flex-col gap-2">
      {stages.map((s, i) => {
        const header = multi && (i === 0 || stages[i - 1].pipeline !== s.pipeline) ? <p key={`h-${s.id}`} className={`text-[11px] font-semibold uppercase tracking-wider text-muted-foreground ${i ? 'mt-2' : ''}`}>{s.pipeline}</p> : null
        const color = s.isWon ? 'var(--primary)' : s.isLost ? '#d03b3b' : COLOR_INBOUND
        const pct = Math.max(4, (s.count / max) * 100)
        return (
          <div key={s.id} className="flex flex-col gap-2">
          {header}
          <div className="flex items-center gap-2 text-xs">
            <span className="w-28 shrink-0 truncate text-muted-foreground" title={s.name}>{s.name}</span>
            <div className="h-4 flex-1 overflow-hidden rounded bg-muted">
              <div className="h-full rounded" style={{ width: `${pct}%`, background: color }} />
            </div>
            <span className="w-6 shrink-0 text-right font-semibold tabular-nums">{s.count}</span>
          </div>
          </div>
        )
      })}
      {stages.length === 0 && <p className="text-xs text-muted-foreground">{t('analytics.noStages')}</p>}
    </div>
  )
}

// Дашборд аналитики — сколько переписок, как быстро отвечаем, какая
// конверсия и выручка, кто из команды сколько сделал. Только для админов
// (видно всей команде, а не только себе) — как и остальные системные панели
// в Настройках (AutomationsPanel, DistributionSettings и т.д.).
export function AnalyticsPanel() {
  const { t, locale } = useLocale()
  const [days, setDays] = useState<7 | 30 | 90>(30)
  const [data, setData] = useState<Summary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/analytics/summary?days=${days}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => { if (json) setData(json); setLoading(false) })
  }, [days])

  const revenueLabel = useMemo(() => (data ? formatMoney(data.kpi.revenue, locale) : '—'), [data, locale])

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="size-5 text-primary" />
          <h3 className="font-display text-lg font-semibold">{t('analytics.title')}</h3>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-border p-0.5">
          {([7, 30, 90] as const).map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`rounded-full px-3 py-1 text-xs font-semibold transition ${days === d ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:bg-muted'}`}>
              {t('analytics.daysCount', { count: d })}
            </button>
          ))}
        </div>
      </div>

      {loading || !data ? (
        <p className="mt-4 text-sm text-muted-foreground">{t('analytics.calculating')}</p>
      ) : (
        <div className="mt-4 flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <StatTile icon={MessagesSquare} label={t('analytics.dialogs')} value={formatNumber(data.kpi.activeContacts)} />
            <StatTile icon={UserPlus} label={t('analytics.newContacts')} value={formatNumber(data.kpi.newContacts)} />
            <StatTile icon={Clock} label={t('analytics.avgResponseTime')} value={data.kpi.avgResponseMinutes === null ? '—' : t('analytics.minutes', { count: data.kpi.avgResponseMinutes })} />
            <StatTile icon={Target} label={t('analytics.conversion')} value={data.kpi.conversionRate === null ? '—' : `${data.kpi.conversionRate}%`} hint={t('analytics.closedHint', { won: data.kpi.dealsWon, total: data.kpi.dealsWon + data.kpi.dealsLost })} />
            <StatTile icon={Wallet} label={t('analytics.revenue')} value={revenueLabel} hint={t('analytics.wonDealsHint', { count: data.kpi.dealsWon })} />
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('analytics.messagesByDay')}</p>
            <VolumeChart data={data.volume} />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('analytics.funnelNow')}</p>
              <FunnelChart stages={data.funnel} />
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t('analytics.teamPeriod')}</p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="pb-1.5 font-medium">{t('analytics.colEmployee')}</th>
                      <th className="pb-1.5 text-right font-medium">{t('analytics.colReplies')}</th>
                      <th className="pb-1.5 text-right font-medium">{t('analytics.colWon')}</th>
                      <th className="pb-1.5 text-right font-medium">{t('analytics.colActive')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.leaderboard.map((row) => (
                      <tr key={row.id} className="border-t border-border">
                        <td className="truncate py-1.5">{row.name}</td>
                        <td className="py-1.5 text-right tabular-nums">{row.sent}</td>
                        <td className="py-1.5 text-right tabular-nums">{row.won}</td>
                        <td className="py-1.5 text-right tabular-nums">{row.active}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.leaderboard.length === 0 && <p className="mt-2 text-xs text-muted-foreground">{t('analytics.noActivity')}</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
