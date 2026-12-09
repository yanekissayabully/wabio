'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Loader2, PhoneCall, AlertTriangle } from 'lucide-react'
import type { CompanyOption } from '@/app/admin/calls/companies'

type CallRow = { id: string; title: string; status: string; createdBy: string; createdAt: string; costUsd: number; company: string | null; chunks: number }

const STATUS: Record<string, [string, string]> = {
  live: ['Идёт', 'bg-emerald-100 text-emerald-800'],
  done: ['Завершён', 'bg-muted text-muted-foreground'],
  applied: ['CRM применена', 'bg-primary/10 text-primary'],
}

// Админка → «Созвоны с AI». Внутренний инструмент команды Wabio, интерфейс только на русском, как вся админка.
export function SalesCallsView({ calls, companies, teamAi }: { calls: CallRow[]; companies: CompanyOption[]; teamAi: boolean }) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function create() {
    setBusy(true)
    setError('')
    const res = await fetch('/api/admin/sales-calls', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, companyId }) }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok && j.id) router.push(`/admin/calls/${j.id}`)
    else {
      setError(j.message || 'Не получилось создать созвон')
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-background p-5 md:p-10">
      <div className="mx-auto max-w-5xl">
        <a href="/admin" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Админ-панель</a>
        <h1 className="mt-3 font-display text-2xl font-semibold">Созвоны с AI</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Ведёте звонок с клиентом в Google Meet — Wabio слушает вкладку Meet и ваш микрофон, расшифровывает разговор и по ходу собирает боли, ТЗ и CRM под клиента: воронку, поля сделки, теги, быстрые ответы и знания для AI-продавца. На компанию клиента всё применяется только по вашей кнопке.
        </p>
        {!teamAi && (
          <p className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            Не задан ключ OpenAI команды Wabio (WABIO_TEAM_OPENAI_API_KEY в Vercel). Без него запись не расшифруется и разбор не запустится.
          </p>
        )}

        <div className="mt-6 rounded-[28px] border border-border bg-card p-6">
          <p className="font-semibold">Новый созвон</p>
          <div className="mt-3 flex flex-col gap-2 md:flex-row">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Кто и о чём, например: Барбершоп Fade, первая встреча" className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary" />
            <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="h-10 rounded-xl border border-border bg-background px-3 text-sm md:w-72">
              <option value="">Компания клиента — выберу позже</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <button onClick={create} disabled={busy} className="flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <PhoneCall className="size-4" />}Начать
            </button>
          </div>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <p className="mt-2 text-xs text-muted-foreground">Клиента пока нет в Wabio — не страшно: попросите его зарегистрироваться прямо на звонке, а компанию выберите перед применением CRM.</p>
        </div>

        <div className="mt-6 overflow-hidden rounded-[28px] border border-border bg-card">
          {calls.length === 0 && <p className="p-6 text-sm text-muted-foreground">Созвонов ещё не было.</p>}
          <ul className="divide-y divide-border">
            {calls.map((c) => (
              <li key={c.id}>
                <a href={`/admin/calls/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 py-4 hover:bg-muted/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.title || 'Без названия'}</span>
                    <span className="block text-xs text-muted-foreground">
                      {new Date(c.createdAt).toLocaleString('ru-RU', { timeZone: 'Asia/Almaty' })} · {c.createdBy}{c.company ? ` · ${c.company}` : ''} · реплик: {c.chunks} · ${c.costUsd.toFixed(2)}
                    </span>
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[c.status]?.[1] ?? 'bg-muted'}`}>{STATUS[c.status]?.[0] ?? c.status}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
