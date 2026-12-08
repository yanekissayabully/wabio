'use client'

import { useEffect, useState } from 'react'
import { Sparkles, Loader2, Wand2 } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Insight = {
  createdAt: string
  days: number
  report: { summary: string; strengths: string[]; problems: string[]; managers: { name: string; advice: string }[]; actions: string[] }
}
type Report = {
  managers: { userId: string; name: string; count: number; average: number; criteria: Record<string, number> }[]
  worst: { contactId: string; contactName: string; day: string; score: number; comment: string; manager: string }[]
  insight: Insight | null
}

const TEXT = {
  ru: {
    title: 'AI-оценка диалогов',
    subtitle: 'Каждую ночь AI оценивает вчерашние переписки менеджеров по шести критериям. Кнопкой — в любой момент, включая сегодняшние.',
    days: (d: number) => `${d} дней`,
    empty: 'Оценок пока нет. Нажмите «Получить AI-анализ» — AI оценит сегодняшние переписки сразу (нужен включённый AI).',
    manager: 'Менеджер',
    dialogs: 'Диалогов',
    avg: 'Средняя',
    worst: 'Диалоги с низкой оценкой',
    analyze: 'Получить AI-анализ',
    analyzing: 'AI оценивает свежие диалоги и готовит выводы — до 2 минут…',
    nothing: 'Пока нечего анализировать: за период менеджеры не отвечали клиентам.',
    scoredNow: (n: number) => (n ? `Оценено новых диалогов: ${n}. ` : ''),
    insightTitle: 'Выводы AI',
    insightAt: (d: string, days: number) => `${d} · за ${days} дней`,
    strengths: 'Что получается',
    problems: 'Что мешает продажам',
    perManager: 'Кому что подтянуть',
    actions: 'Что сделать на этой неделе',
    failed: 'Не получилось, попробуйте ещё раз',
    criteria: { greeting: 'Приветствие', speed: 'Скорость', need: 'Потребность', price: 'Цена', nextStep: 'Следующий шаг', politeness: 'Вежливость' } as Record<string, string>,
  },
  kk: {
    title: 'Диалогтардың AI-бағасы',
    subtitle: 'AI әр түнде менеджерлердің кешегі хат алмасуын алты критерий бойынша бағалайды. Батырмамен — кез келген уақытта, бүгінгілерін де.',
    days: (d: number) => `${d} күн`,
    empty: 'Әзірге бағалар жоқ. «AI-талдау алу» батырмасын басыңыз — AI бүгінгі хат алмасуды бірден бағалайды (AI қосулы болуы керек).',
    manager: 'Менеджер',
    dialogs: 'Диалогтар',
    avg: 'Орташа',
    worst: 'Төмен бағаланған диалогтар',
    analyze: 'AI-талдау алу',
    analyzing: 'AI жаңа диалогтарды бағалап, қорытынды дайындауда — 2 минутқа дейін…',
    nothing: 'Талдайтын ештеңе жоқ: кезеңде менеджерлер клиенттерге жауап бермеген.',
    scoredNow: (n: number) => (n ? `Жаңа бағаланған диалогтар: ${n}. ` : ''),
    insightTitle: 'AI қорытындысы',
    insightAt: (d: string, days: number) => `${d} · ${days} күн`,
    strengths: 'Не жақсы',
    problems: 'Сатуға не кедергі',
    perManager: 'Кімге не жақсарту керек',
    actions: 'Осы аптада не істеу керек',
    failed: 'Болмады, қайталап көріңіз',
    criteria: { greeting: 'Сәлемдесу', speed: 'Жылдамдық', need: 'Қажеттілік', price: 'Баға', nextStep: 'Келесі қадам', politeness: 'Сыпайылық' } as Record<string, string>,
  },
  en: {
    title: 'AI conversation scores',
    subtitle: 'Every night, AI scores managers’ conversations from the previous day using six criteria. Run it anytime with the button, including for today.',
    days: (d: number) => `${d} ${d === 1 ? 'day' : 'days'}`,
    empty: 'No scores yet. Select “Get AI analysis” to score today’s conversations now (AI must be enabled).',
    manager: 'Manager',
    dialogs: 'Conversations',
    avg: 'Average',
    worst: 'Low-scoring conversations',
    analyze: 'Get AI analysis',
    analyzing: 'AI is scoring recent conversations and preparing insights — up to 2 minutes…',
    nothing: 'Nothing to analyze yet: managers didn’t reply to customers during this period.',
    scoredNow: (n: number) => (n ? `New conversations scored: ${n}. ` : ''),
    insightTitle: 'AI insights',
    insightAt: (d: string, days: number) => `${d} · last ${days} ${days === 1 ? 'day' : 'days'}`,
    strengths: 'What’s working',
    problems: 'What’s hurting sales',
    perManager: 'What each manager can improve',
    actions: 'What to do this week',
    failed: 'Something went wrong. Try again',
    criteria: { greeting: 'Greeting', speed: 'Speed', need: 'Needs', price: 'Price', nextStep: 'Next step', politeness: 'Courtesy' } as Record<string, string>,
  },
}

const tone = (v: number) => (v >= 8 ? 'text-emerald-700' : v >= 6 ? 'text-amber-700' : 'text-red-600')

function List({ title, items, dot }: { title: string; items: string[]; dot: string }) {
  if (!items.length) return null
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {items.map((s, i) => (
          <li key={i} className="flex gap-2 text-sm"><span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${dot}`} />{s}</li>
        ))}
      </ul>
    </div>
  )
}

export function AiScoringPanel() {
  const { locale } = useLocale()
  const tx = TEXT[locale]
  const [days, setDays] = useState(7)
  const [report, setReport] = useState<Report | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = (d = days) => fetch(`/api/ai/scores?days=${d}`).then((r) => (r.ok ? r.json() : null)).then(setReport).catch(() => null)
  useEffect(() => { load(days) }, [days]) // eslint-disable-line react-hooks/exhaustive-deps

  async function analyze() {
    setBusy(true)
    setNote('')
    const res = await fetch('/api/ai/scores/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ days }) }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    if (!res?.ok) setNote(data.message || tx.failed)
    else setNote(tx.scoredNow(data.scored ?? 0) + (data.insight ? '' : tx.nothing))
    await load(days)
    setBusy(false)
  }

  const insight = report?.insight
  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Sparkles className="size-5 text-primary" />{tx.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{tx.subtitle}</p>
        </div>
        <div className="flex gap-1">
          {[7, 30].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`rounded-full px-3 py-1 text-xs font-semibold ${days === d ? 'bg-ink text-ink-foreground' : 'border border-border'}`}>{tx.days(d)}</button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button onClick={analyze} disabled={busy} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          {tx.analyze}
        </button>
        {(busy || note) && <p className="text-sm text-muted-foreground">{busy ? tx.analyzing : note}</p>}
      </div>

      {insight && (
        <div className="mt-5 rounded-2xl border border-primary/20 bg-primary/5 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold">{tx.insightTitle}</p>
            <p className="text-xs text-muted-foreground">{tx.insightAt(new Date(insight.createdAt).toLocaleString(INTL_LOCALE[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), insight.days)}</p>
          </div>
          <p className="mt-2 text-sm">{insight.report.summary}</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <List title={tx.problems} items={insight.report.problems} dot="bg-red-500" />
            <List title={tx.strengths} items={insight.report.strengths} dot="bg-emerald-500" />
            <List title={tx.actions} items={insight.report.actions} dot="bg-primary" />
            {insight.report.managers.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tx.perManager}</p>
                <ul className="mt-1.5 flex flex-col gap-1.5">
                  {insight.report.managers.map((m, i) => <li key={i} className="text-sm"><span className="font-semibold">{m.name}:</span> {m.advice}</li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {report && report.managers.length === 0 && !insight && <p className="mt-4 text-sm text-muted-foreground">{tx.empty}</p>}

      {report && report.managers.length > 0 && (
        <>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-3">{tx.manager}</th>
                  <th className="py-2 pr-3">{tx.dialogs}</th>
                  <th className="py-2 pr-3">{tx.avg}</th>
                  {Object.values(tx.criteria).map((c) => <th key={c} className="py-2 pr-3">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {report.managers.map((m) => (
                  <tr key={m.userId} className="border-b border-border last:border-0">
                    <td className="py-2 pr-3 font-medium">{m.name}</td>
                    <td className="py-2 pr-3 tabular-nums">{m.count}</td>
                    <td className={`py-2 pr-3 font-semibold tabular-nums ${tone(m.average)}`}>{m.average}</td>
                    {Object.keys(tx.criteria).map((c) => <td key={c} className={`py-2 pr-3 tabular-nums ${tone(m.criteria[c])}`}>{m.criteria[c]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {report.worst.length > 0 && (
            <>
              <p className="mt-5 text-sm font-semibold">{tx.worst}</p>
              <ul className="mt-2 divide-y divide-border">
                {report.worst.map((w) => (
                  <li key={`${w.contactId}-${w.day}`} className="py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <a href={`/inbox?chat=${w.contactId}`} className="font-medium text-primary">{w.contactName}</a>
                      <span className={`shrink-0 font-semibold tabular-nums ${tone(w.score)}`}>{w.score}/10</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{w.day} · {w.manager}</p>
                    <p className="mt-0.5 text-xs">{w.comment}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  )
}
