'use client'

import { useEffect, useState } from 'react'
import { money } from '@/lib/deal-constants'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Stage = { id: string; name: string }
type Member = { id: string; email: string; name: string | null }
type Entry = { id: string; actorName: string; action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; createdAt: string }

// Поля сделки, изменение которых стоит показывать в истории — остальные
// (внутренние технические метки вроде stageEnteredAt/paymentCheckAt) слишком
// шумные для человека, читающего "что произошло со сделкой".
const TRACKED_FIELDS = [
  'title', 'stageId', 'assigneeId', 'budget', 'chatStatus', 'isWorkingChat',
  'lossReason', 'lossReasonOther', 'source', 'channel', 'utmSource', 'nps',
  'paymentMethod', 'deliveryAddress', 'deliveryMethod',
] as const

// Журнал изменений сделки — видно всей команде (не только админам), в
// отличие от общего "Журнала действий" компании в Настройках. Переиспользует
// уже существующий ActivityLog (см. lib/activity-log.ts) — отдельного
// хранилища под это заводить не пришлось.
export function DealHistoryPanel({ dealId, stages, members }: { dealId: string; stages: Stage[]; members: Member[] }) {
  const { t, locale } = useLocale()
  const [entries, setEntries] = useState<Entry[] | null>(null)

  useEffect(() => {
    fetch(`/api/deals/${dealId}/history`).then(async (res) => {
      if (res.ok) setEntries((await res.json()).entries)
    })
  }, [dealId])

  function fieldLabel(key: string): string {
    return t(`dealHistory.field.${key}`)
  }

  function formatValue(key: string, value: unknown): string {
    if (value === null || value === undefined || value === '') return t('dealHistory.empty')
    if (key === 'stageId') return stages.find((s) => s.id === value)?.name ?? String(value)
    if (key === 'assigneeId') return members.find((m) => m.id === value)?.name || members.find((m) => m.id === value)?.email || t('dealHistory.empty')
    if (key === 'budget') return money(Number(value), locale) ?? t('dealHistory.empty')
    if (key === 'isWorkingChat') return value ? t('dealHistory.yes') : t('dealHistory.no')
    return String(value)
  }

  function summarize(e: Entry): { field: string; from: string; to: string }[] {
    if (e.action === 'create') {
      return [{ field: t('dealHistory.created'), from: '', to: '' }]
    }
    if (!e.before || !e.after) return []
    const changes: { field: string; from: string; to: string }[] = []
    for (const key of TRACKED_FIELDS) {
      const beforeVal = (e.before as any)[key]
      const afterVal = (e.after as any)[key]
      if (beforeVal !== afterVal) {
        changes.push({ field: fieldLabel(key), from: formatValue(key, beforeVal), to: formatValue(key, afterVal) })
      }
    }
    return changes
  }

  if (entries === null) return <p className="text-xs text-muted-foreground">{t('dealHistory.loading')}</p>
  if (entries.length === 0) return <p className="text-xs text-muted-foreground">{t('dealHistory.empty2')}</p>

  return (
    <div className="flex flex-col gap-2">
      {entries.map((e) => {
        const changes = summarize(e)
        if (changes.length === 0) return null
        return (
          <div key={e.id} className="rounded-xl border border-border px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span className="font-medium text-foreground">{e.actorName}</span>
              <span>{new Date(e.createdAt).toLocaleString(INTL_LOCALE[locale])}</span>
            </div>
            <div className="mt-1 flex flex-col gap-0.5">
              {changes.map((c, i) => (
                <p key={i}>
                  {c.field === t('dealHistory.created')
                    ? c.field
                    : <>{c.field}: <span className="text-muted-foreground">{c.from}</span> → <span className="font-medium">{c.to}</span></>}
                </p>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
