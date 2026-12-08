'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useState } from 'react'
import { X, ChevronLeft, Download } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type BroadcastListItem = {
  id: string
  createdAt: string
  templateName: string
  createdByName: string | null
  total: number
  sent: number
  skipped: number
  failed: number
  delivered: number
  read: number
}

type RecipientRow = {
  contact: { id: string; name: string | null; waId: string }
  status: 'SENT' | 'SKIPPED' | 'FAILED'
  error: string | null
  messageStatus: string | null
  messageError: string | null
}

type BroadcastDetail = {
  id: string
  createdAt: string
  templateName: string
  createdByName: string | null
  recipients: RecipientRow[]
}

function recipientStatusLabel(t: (key: string) => string, r: RecipientRow): { text: string; cls: string } {
  if (r.status === 'SKIPPED') return { text: t('broadcastHistory.statusSkipped'), cls: 'bg-muted text-muted-foreground' }
  if (r.status === 'FAILED') return { text: t('broadcastHistory.statusFailed'), cls: 'bg-red-500/15 text-red-600' }
  // SENT — дальше смотрим живой статус сообщения (обновляется вебхуком)
  if (r.messageStatus === 'read') return { text: t('broadcastHistory.statusRead'), cls: 'bg-primary/15 text-primary' }
  if (r.messageStatus === 'delivered') return { text: t('broadcastHistory.statusDelivered'), cls: 'bg-primary/15 text-primary' }
  if (r.messageStatus === 'failed') return { text: t('broadcastHistory.statusMessageFailed'), cls: 'bg-red-500/15 text-red-600' }
  return { text: t('broadcastHistory.statusSent'), cls: 'bg-amber-500/15 text-amber-600' }
}

// История рассылок — список + отчёт по одной (кто получил, кому доставлено/
// прочитано, кто пропущен и почему). Раньше после отправки была только
// сиюминутная сводка "отправлено X/не удалось Y", которая никуда не сохранялась.
export function BroadcastHistoryModal({ initialBroadcastId, onClose }: { initialBroadcastId?: string; onClose: () => void }) {
  const { t, locale, tr } = useLocale()
  const [list, setList] = useState<BroadcastListItem[] | null>(null)
  const [detail, setDetail] = useState<BroadcastDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  useEffect(() => {
    fetch('/api/broadcasts').then(async (res) => { if (res.ok) setList((await res.json()).broadcasts) })
    // Открыто сразу после отправки ("Открыть отчёт") — идём прямо в отчёт по
    // этой рассылке, а не заставляем искать её в списке.
    if (initialBroadcastId) openDetail(initialBroadcastId)
  }, [initialBroadcastId])

  async function openDetail(id: string) {
    setLoadingDetail(true)
    setDetail(null)
    try {
      const res = await fetch(`/api/broadcasts/${id}`)
      if (res.ok) setDetail((await res.json()).broadcast)
    } finally {
      setLoadingDetail(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border border-border bg-card" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-border p-5">
          <div className="flex min-w-0 items-center gap-2">
            {detail && (
              <button onClick={() => setDetail(null)} className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted">
                <ChevronLeft className="size-4" />
              </button>
            )}
            <h3 className="min-w-0 truncate font-display text-base font-semibold">
              {detail ? detail.templateName : t('broadcastHistory.title')}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {detail && (
              <a href={`/api/broadcasts/${detail.id}/export`} title={t('broadcastHistory.exportCsv')} className="grid size-8 place-items-center rounded-full text-muted-foreground transition hover:bg-muted">
                <Download className="size-4" />
              </a>
            )}
            <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {!detail && !loadingDetail && (
            <>
              {list === null && <p className="text-sm text-muted-foreground">{t('broadcastHistory.loading')}</p>}
              {list?.length === 0 && <p className="text-sm text-muted-foreground">{t('broadcastHistory.empty')}</p>}
              <div className="flex flex-col gap-2">
                {list?.map((b) => (
                  <button key={b.id} onClick={() => openDetail(b.id)} className="rounded-xl border border-border p-3 text-left text-sm transition hover:border-primary/40">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate font-medium">{b.templateName}</p>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{new Date(b.createdAt).toLocaleString(INTL_LOCALE[locale])}</span>
                    </div>
                    {b.createdByName && <p className="mt-0.5 text-[11px] text-muted-foreground">{t('broadcastHistory.by')} {b.createdByName}</p>}
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {t('broadcastHistory.summary', { sent: b.sent, delivered: b.delivered, read: b.read, failed: b.failed, skipped: b.skipped })}
                    </p>
                  </button>
                ))}
              </div>
            </>
          )}

          {loadingDetail && <p className="text-sm text-muted-foreground">{t('broadcastHistory.loading')}</p>}

          {detail && !loadingDetail && (
            <div className="flex flex-col gap-1.5">
              {detail.recipients.map((r) => {
                const label = recipientStatusLabel(t, r)
                const errorText = r.error || r.messageError
                return (
                  <div key={r.contact.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{r.contact.name || `+${r.contact.waId}`}</p>
                      {errorText && <p className="truncate text-[11px] text-red-600">{errorText}</p>}
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${label.cls}`}>{label.text}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
