'use client'

import { useEffect, useState } from 'react'
import { Loader2, RefreshCw, Store } from 'lucide-react'

type State = {
  status: { catalogId: string | null; visible: boolean | null; cart: boolean | null; syncedAt: string | null; error: string; numbers?: { phone: string | null; hasCatalog: boolean }[] } | null
  counts: { synced: number; noPhoto: number; active: number }
  message?: string
}

// Каталог в профиле WhatsApp: привязать каталог Meta к номеру, выгрузить товары, показать в профиле.
export function WaCatalogPanel() {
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
      if (label === 'sync') setMsg(`Выгружено: ${j.sent}${j.removed ? `, убрано: ${j.removed}` : ''}${j.skipped ? `, без фото пропущено: ${j.skipped}` : ''}. Meta проверяет товары — в профиле появятся в течение нескольких минут.`)
      else setMsg(j.warning || 'Готово')
      await load()
    } else {
      setError(j.message || 'Не получилось')
      if (j.error === 'permission') setNeedsManual(true)
    }
    setBusy('')
  }

  if (!s) return null
  const st = s.status
  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Store className="size-5 text-primary" />Каталог в WhatsApp</h3>
      <p className="mt-1 text-sm text-muted-foreground">Товары появятся в профиле компании в WhatsApp (кнопка «Каталог»). Менеджер отправляет карточки товаров прямо в чат, а корзина клиента приходит заказом в сделку.</p>

      {!st ? (
        <p className="mt-3 text-sm text-amber-800">{s.message || 'Сначала подключите номер WhatsApp'}</p>
      ) : !st.catalogId ? (
        <div className="mt-4 rounded-2xl border border-border p-4 text-sm">
          <p className="font-semibold">Каталог ещё не подключён</p>
          <button onClick={() => post({ action: 'connect' }, 'connect')} disabled={!!busy} className="mt-3 flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy === 'connect' && <Loader2 className="size-4 animate-spin" />}Создать и подключить каталог</button>
          {(needsManual || st.error) && (
            <div className="mt-4 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">Если автоматически не получилось — вручную, 3 минуты:</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>business.facebook.com → Commerce Manager → «Создать каталог» → «Электронная коммерция» → загрузка вручную.</li>
                <li>WhatsApp Manager → ваш аккаунт → «Каталог» → выберите этот каталог.</li>
                <li>Нажмите «Подключить» с пустым полем — Wabio попробует найти привязанный каталог сам. Не нашёл — вставьте ID каталога (число в адресе Commerce Manager после catalogs/).</li>
              </ol>
              <div className="mt-2 flex gap-2">
                <input value={catalogId} onChange={(e) => setCatalogId(e.target.value.replace(/\D/g, ''))} placeholder="ID каталога (необязательно)" className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary" />
                <button onClick={() => post({ action: 'connect', catalogId }, 'connect')} disabled={!!busy} className="h-9 rounded-lg border border-border px-3 text-xs font-semibold disabled:opacity-50">Подключить</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3 text-sm">
          <p>Каталог подключён · ID <span className="font-mono text-xs">{st.catalogId}</span>{st.syncedAt ? ` · выгружали ${new Date(st.syncedAt).toLocaleString('ru-RU')}` : ''}</p>
          {st.numbers && st.numbers.length > 1 && (
            <p className="text-xs text-muted-foreground">Номера: {st.numbers.map((n) => `${n.phone ?? '—'} ${n.hasCatalog ? '✓ каталог' : '— без каталога'}`).join(' · ')}. Чтобы привязать ко всем, вставьте ID каталога и нажмите «Подключить».</p>
          )}
          <p className="text-xs text-muted-foreground">В каталоге WhatsApp: {s.counts.synced} из {s.counts.active} товаров{s.counts.noPhoto ? ` · без фото ${s.counts.noPhoto} — WhatsApp показывает только товары с фото` : ''}.</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => post({ action: 'sync' }, 'sync')} disabled={!!busy} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy === 'sync' ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}Выгрузить товары в WhatsApp</button>
            <button onClick={() => post({ action: 'visibility', visible: !st.visible, cart: true }, 'vis')} disabled={!!busy} className="h-10 rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-50">{st.visible ? 'Скрыть каталог в профиле' : 'Показать каталог в профиле'}</button>
          </div>
          {st.visible === false && <p className="text-xs text-amber-800">Каталог сейчас скрыт в профиле — клиенты его не видят.</p>}
          <p className="text-xs text-muted-foreground">Если выгрузка недоступна (каталог создан вручную), заведите товары в Commerce Manager и в поле «ID контента» укажите артикул из Wabio — тогда кнопка «Товары» в чате и заказы из корзины работают так же.</p>
          <div className="flex gap-2">
            <input value={catalogId} onChange={(e) => setCatalogId(e.target.value.replace(/\D/g, ''))} placeholder="ID каталога — подключить заново ко всем номерам" className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary" />
            <button onClick={() => post({ action: 'connect', catalogId }, 'connect')} disabled={!catalogId || !!busy} className="h-9 rounded-lg border border-border px-3 text-xs font-semibold disabled:opacity-50">{busy === 'connect' ? '…' : 'Подключить'}</button>
          </div>
        </div>
      )}
      {msg && <p className="mt-3 text-sm text-emerald-700">{msg}</p>}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  )
}
