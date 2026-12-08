'use client'

import { useEffect, useState } from 'react'
import { Loader2, RefreshCw, Store } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type State = {
  status: { catalogId: string | null; visible: boolean | null; cart: boolean | null; syncedAt: string | null; error: string; numbers?: { phone: string | null; hasCatalog: boolean }[] } | null
  counts: { synced: number; noPhoto: number; active: number }
  message?: string
}

// Каталог в профиле WhatsApp: привязать каталог Meta к номеру, выгрузить товары, показать в профиле.
export function WaCatalogPanel() {
  const { tr, locale } = useLocale()
  const [s, setS] = useState<State | null>(null)
  const [busy, setBusy] = useState('')
  const [catalogId, setCatalogId] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [needsManual, setNeedsManual] = useState(false)

  const load = () => fetch('/api/wa-catalog').then((r) => r.json()).then(setS).catch(() => null)
  useEffect(() => { load() }, [])

  async function post(body: Record<string, unknown>, label: string) {
    setBusy(label)
    setError('')
    setMsg('')
    const res = await fetch('/api/wa-catalog', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) {
      if (label === 'sync') setMsg(tr('Выгружено: {0}', j.sent) + (j.removed ? tr(', убрано: {0}', j.removed) : '') + (j.skipped ? tr(', без фото пропущено: {0}', j.skipped) : '') + tr('. Meta проверяет товары — в профиле появятся в течение нескольких минут.'))
      else setMsg(tr(j.warning) || tr("Готово"))
      await load()
    } else {
      setError(tr(j.message) || tr("Не получилось"))
      if (j.error === 'permission') setNeedsManual(true)
    }
    setBusy('')
  }

  if (!s) return null
  const st = s.status
  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Store className="size-5 text-primary" />{tr("Каталог в WhatsApp")}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{tr("Товары появятся в профиле компании в WhatsApp (кнопка «Каталог»). Менеджер отправляет карточки товаров прямо в чат, а корзина клиента приходит заказом в сделку.")}</p>

      {!st ? (
        <p className="mt-3 text-sm text-amber-800">{tr(s.message) || tr("Сначала подключите номер WhatsApp")}</p>
      ) : !st.catalogId ? (
        <div className="mt-4 rounded-2xl border border-border p-4 text-sm">
          <p className="font-semibold">{tr("Каталог ещё не подключён")}</p>
          <button onClick={() => post({ action: 'connect' }, 'connect')} disabled={!!busy} className="mt-3 flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy === 'connect' && <Loader2 className="size-4 animate-spin" />}{tr("Создать и подключить каталог")}</button>
          {(needsManual || st.error) && (
            <div className="mt-4 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">{tr("Если автоматически не получилось — вручную, 3 минуты:")}</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>{tr("business.facebook.com → Commerce Manager → «Создать каталог» → «Электронная коммерция» → загрузка вручную.")}</li>
                <li>{tr("WhatsApp Manager → ваш аккаунт → «Каталог» → выберите этот каталог.")}</li>
                <li>{tr("Нажмите «Подключить» с пустым полем — Wabio попробует найти привязанный каталог сам. Не нашёл — вставьте ID каталога (число в адресе Commerce Manager после catalogs/).")}</li>
              </ol>
              <div className="mt-2 flex gap-2">
                <input value={catalogId} onChange={(e) => setCatalogId(e.target.value.replace(/\D/g, ''))} placeholder={tr("ID каталога (необязательно)")} className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary" />
                <button onClick={() => post({ action: 'connect', catalogId }, 'connect')} disabled={!!busy} className="h-9 rounded-lg border border-border px-3 text-xs font-semibold disabled:opacity-50">{tr("Подключить")}</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3 text-sm">
          <p>{tr("Каталог подключён · ID")}{" "}<span className="font-mono text-xs">{st.catalogId}</span>{st.syncedAt ? tr(" · выгружали {0}", new Date(st.syncedAt).toLocaleString(INTL_LOCALE[locale])) : ''}</p>
          {st.numbers && st.numbers.length > 1 && (
            <p className="text-xs text-muted-foreground">{tr("Номера:")}{" "}{st.numbers.map((n) => `${n.phone ?? '—'} ${n.hasCatalog ? tr('✓ каталог') : tr('— без каталога')}`).join(' · ')}{tr(". Чтобы привязать ко всем, вставьте ID каталога и нажмите «Подключить».")}</p>
          )}
          <p className="text-xs text-muted-foreground">{tr("В каталоге WhatsApp:")}{" "}{s.counts.synced}{" "}{tr("из")}{" "}{s.counts.active}{" "}{tr("товаров")}{s.counts.noPhoto ? tr(" · без фото {0} — WhatsApp показывает только товары с фото", s.counts.noPhoto) : ''}.</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => post({ action: 'sync' }, 'sync')} disabled={!!busy} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy === 'sync' ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}{tr("Выгрузить товары в WhatsApp")}</button>
            <button onClick={() => post({ action: 'visibility', visible: !st.visible, cart: true }, 'vis')} disabled={!!busy} className="h-10 rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-50">{st.visible ? tr("Скрыть каталог в профиле") : tr("Показать каталог в профиле")}</button>
          </div>
          {st.visible === false && <p className="text-xs text-amber-800">{tr("Каталог сейчас скрыт в профиле — клиенты его не видят.")}</p>}
          <p className="text-xs text-muted-foreground">{tr("Если выгрузка недоступна (каталог создан вручную), заведите товары в Commerce Manager и в поле «ID контента» укажите артикул из Wabio — тогда кнопка «Товары» в чате и заказы из корзины работают так же.")}</p>
          <div className="flex gap-2">
            <input value={catalogId} onChange={(e) => setCatalogId(e.target.value.replace(/\D/g, ''))} placeholder={tr("ID каталога — подключить заново ко всем номерам")} className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary" />
            <button onClick={() => post({ action: 'connect', catalogId }, 'connect')} disabled={!catalogId || !!busy} className="h-9 rounded-lg border border-border px-3 text-xs font-semibold disabled:opacity-50">{busy === 'connect' ? '…' : tr("Подключить")}</button>
          </div>
        </div>
      )}
      {msg && <p className="mt-3 text-sm text-emerald-700">{msg}</p>}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  )
}
