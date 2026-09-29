'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { WhatsAppConnect } from '@/components/whatsapp-connect'

type Account = { id: string; displayPhoneNumber: string; status: string; isCoexistence: boolean }

function statusLabels(t: (key: string) => string): Record<string, { text: string; cls: string }> {
  return {
    ACTIVE: { text: t('whatsappAccounts.statusActive'), cls: 'bg-primary/15 text-primary' },
    PENDING: { text: t('whatsappAccounts.statusPending'), cls: 'bg-amber-500/15 text-amber-600' },
    ERROR: { text: t('whatsappAccounts.statusError'), cls: 'bg-red-500/15 text-red-600' },
    DISCONNECTED: { text: t('whatsappAccounts.statusDisconnected'), cls: 'bg-muted text-muted-foreground' },
  }
}

// Раньше "Подключить WhatsApp" показывался только на самом первом онбординге
// (пока у компании вообще нет ни одного номера) — если понадобилось
// добавить ЕЩЁ один номер позже, сделать это было физически негде в
// интерфейсе. Эта карточка в Настройках закрывает этот пробел — список уже
// подключённых номеров + возможность подключить ещё один в любой момент.
export function WhatsAppAccountsPanel({ accounts }: { accounts: Account[] }) {
  const { t } = useLocale()
  const router = useRouter()
  const statusLabel = statusLabels(t)
  const [adding, setAdding] = useState(false)

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-lg font-semibold">{t('whatsappAccounts.title')}</h3>
        {!adding && (
          <button onClick={() => setAdding(true)} title={t('whatsappAccounts.addAnother')} className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition active:scale-[0.95]">
            <Plus className="size-3.5" />
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2">
        {accounts.map((a) => (
          <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-4 py-2.5 text-sm">
            <span className="min-w-0 truncate font-medium">{a.displayPhoneNumber}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              {a.isCoexistence && <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-semibold text-muted-foreground">{t('whatsappAccounts.coexistence')}</span>}
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusLabel[a.status]?.cls ?? 'bg-muted'}`}>{statusLabel[a.status]?.text ?? a.status}</span>
            </div>
          </div>
        ))}
        {accounts.length === 0 && <p className="text-sm text-muted-foreground">{t('whatsappAccounts.none')}</p>}
      </div>

      {adding && (
        <div className="mt-4">
          <WhatsAppConnect onConnected={() => { setAdding(false); router.refresh() }} />
        </div>
      )}
    </div>
  )
}
