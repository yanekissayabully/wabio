'use client'

import { useEffect, useState } from 'react'
import { ShoppingBag, Loader2, RefreshCw, Check } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Shop = { tokenLast4: string; enabled: boolean; stageId: string | null; autoAccept: boolean; newOrderTemplateId: string | null; doneTemplateId: string | null; lastSyncAt: string | null; lastError: string }
type Order = { id: string; code: string; status: string; statusLabel: string; total: number; customerName: string; contactId: string | null; orderedAt: string }
type Data = { shop: Shop | null; orders: Order[]; stages: { id: string; label: string }[]; templates: { id: string; name: string; body: string | null }[] }

const field = 'h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary'

// Настройки → Kaspi Магазин: токен продавца, куда падают заказы, автопринятие и сообщения клиенту.
export function KaspiShopPanel() {
  const { tr, locale } = useLocale()
  const [d, setD] = useState<Data | null>(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const load = () => fetch('/api/kaspi-shop').then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => null)
  useEffect(() => { load() }, [])

  async function put(body: Record<string, unknown>, label = 'save') {
    setBusy(label)
    setError('')
    setMsg('')
    const res = await fetch('/api/kaspi-shop', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) { setMsg(tr("Сохранено")); setToken(''); await load() } else setError(tr(j.message) || tr("Не получилось"))
    setBusy('')
  }
  async function sync() {
    setBusy('sync')
    setError('')
    const res = await fetch('/api/kaspi-shop/sync', { method: 'POST' }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok) setMsg(tr("Новых заказов: {0}, обновлено: {1}", j.created, j.updated))
    else setError(tr(j.message) || tr("Не получилось"))
    await load()
    setBusy('')
  }
  async function accept(o: Order) {
    setBusy(o.id)
    const res = await fetch(`/api/kaspi-shop/orders/${o.id}/accept`, { method: 'POST' }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    if (!res?.ok) setError(tr(j.message) || tr("Не получилось"))
    await load()
    setBusy('')
  }

  if (!d) return null
  const shop = d.shop
  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><ShoppingBag className="size-5 text-primary" />{tr("Kaspi Магазин")}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{tr("Заказы с Kaspi.kz сами появляются сделками: с покупателем, составом и суммой. Статусы обновляются: выдан — сделка выиграна, отменён — проиграна.")}</p>

      <div className="mt-4 rounded-2xl border border-border p-4">
        <p className="text-sm font-semibold">{shop ? tr("Подключён · токен …{0}", shop.tokenLast4) : tr("Подключение")}</p>
        {!shop && (
          <ol className="mt-1 list-decimal pl-5 text-xs text-muted-foreground">
            <li>{tr("В кабинете продавца Kaspi найдите раздел с токеном API в настройках магазина и создайте токен.")}</li>
            <li>{tr("Скопируйте его сюда. Не нашли — спросите поддержку Kaspi для партнёров: «как получить токен API Магазина».")}</li>
          </ol>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={shop ? tr("Новый токен (если нужно заменить)") : tr("Токен API Kaspi")} className={`${field} min-w-0 flex-1`} />
          <button onClick={() => put({ token })} disabled={!token.trim() || !!busy} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy === 'save' && <Loader2 className="size-4 animate-spin" />}{shop ? tr("Заменить") : tr("Подключить")}</button>
        </div>
      </div>

      {shop && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-muted-foreground">{tr("Этап для новых заказов")}
              <select value={shop.stageId ?? ''} onChange={(e) => put({ stageId: e.target.value || null })} className={`${field} mt-1 w-full text-foreground`}>
                <option value="">{tr("Первый этап основной воронки")}</option>
                {d.stages.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 self-end text-sm">
              <input type="checkbox" checked={shop.autoAccept} onChange={(e) => put({ autoAccept: e.target.checked })} className="size-4" />
              {tr("Принимать новые заказы в Kaspi автоматически")}
            </label>
            <label className="text-xs text-muted-foreground">{tr("Сообщение клиенту о новом заказе (шаблон WhatsApp)")}
              <select value={shop.newOrderTemplateId ?? ''} onChange={(e) => put({ newOrderTemplateId: e.target.value || null })} className={`${field} mt-1 w-full text-foreground`}>
                <option value="">{tr("Не отправлять")}</option>
                {d.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">{tr("Сообщение, когда заказ выдан")}
              <select value={shop.doneTemplateId ?? ''} onChange={(e) => put({ doneTemplateId: e.target.value || null })} className={`${field} mt-1 w-full text-foreground`}>
                <option value="">{tr("Не отправлять")}</option>
                {d.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{tr("Покупатель с Kaspi вам ещё не писал, поэтому WhatsApp разрешает только одобренный шаблон. В шаблоне по порядку подставятся:")}{" "}{'{{1}}'}{" "}{tr("— имя,")}{" "}{'{{2}}'}{" "}{tr("— номер заказа,")}{" "}{'{{3}}'}{" "}{tr("— сумма. Создать шаблон: Шаблоны → Новый.")}</p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button onClick={sync} disabled={!!busy} className="flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-50">{busy === 'sync' ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}{tr("Забрать заказы сейчас")}</button>
            <span className="text-xs text-muted-foreground">{shop.lastSyncAt ? tr("Последняя проверка: {0}", new Date(shop.lastSyncAt).toLocaleString(INTL_LOCALE[locale])) : tr("Ещё не проверяли")}{" "}{tr("· сами проверяем каждые несколько минут, пока открыт Wabio")}</span>
            <label className="ml-auto flex items-center gap-2 text-xs"><input type="checkbox" checked={shop.enabled} onChange={(e) => put({ enabled: e.target.checked })} className="size-4" />{tr("Включено")}</label>
          </div>
          {shop.lastError && <p className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{tr("Последняя ошибка:")}{" "}{tr(shop.lastError)}</p>}
        </>
      )}
      {msg && <p className="mt-2 flex items-center gap-1.5 text-sm text-emerald-700"><Check className="size-4" />{msg}</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      {d.orders.length > 0 && (
        <>
          <p className="mt-6 text-sm font-semibold">{tr("Последние заказы")}</p>
          <ul className="mt-2 divide-y divide-border text-sm">
            {d.orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1">
                  {o.contactId ? <a href={`/inbox?chat=${o.contactId}`} className="font-semibold text-primary">№{o.code} · {o.customerName || tr("покупатель")}</a> : <span className="font-semibold">№{o.code} · {o.customerName || tr("покупатель")}</span>}
                  <span className="block text-xs text-muted-foreground">{new Date(o.orderedAt).toLocaleString(INTL_LOCALE[locale])} · {o.total.toLocaleString('ru-RU')} ₸</span>
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${o.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : o.status === 'CANCELLED' || o.status === 'RETURNED' ? 'bg-red-50 text-red-600' : 'bg-muted text-muted-foreground'}`}>{o.statusLabel}</span>
                {o.status === 'APPROVED_BY_BANK' && <button onClick={() => accept(o)} disabled={!!busy} className="rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50">{busy === o.id ? '…' : tr("Принять")}</button>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
