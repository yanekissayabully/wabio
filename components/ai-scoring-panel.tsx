'use client'

import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Report = {
  managers: { userId: string; name: string; count: number; average: number; criteria: Record<string, number> }[]
  worst: { contactId: string; contactName: string; day: string; score: number; comment: string; manager: string }[]
}

const TEXT = {
  ru: {
    title: 'AI-оценка диалогов',
    subtitle: 'Каждую ночь AI оценивает вчерашние переписки менеджеров по шести критериям.',
    days: (d: number) => `${d} дней`,
    empty: 'Оценок пока нет: они появятся на следующее утро после первых ответов клиентам (нужен включённый AI).',
    manager: 'Менеджер',
    dialogs: 'Диалогов',
    avg: 'Средняя',
    worst: 'Диалоги с низкой оценкой',
    criteria: { greeting: 'Приветствие', speed: 'Скорость', need: 'Потребность', price: 'Цена', nextStep: 'Следующий шаг', politeness: 'Вежливость' } as Record<string, string>,
  },
  kk: {
    title: 'Диалогтардың AI-бағасы',
    subtitle: 'AI әр түнде менеджерлердің кешегі хат алмасуын алты критерий бойынша бағалайды.',
    days: (d: number) => `${d} күн`,
    empty: 'Әзірге бағалар жоқ: олар клиенттерге алғашқы жауаптан кейінгі таңертең пайда болады (AI қосулы болуы керек).',
    manager: 'Менеджер',
    dialogs: 'Диалогтар',
    avg: 'Орташа',
    worst: 'Төмен бағаланған диалогтар',
    criteria: { greeting: 'Сәлемдесу', speed: 'Жылдамдық', need: 'Қажеттілік', price: 'Баға', nextStep: 'Келесі қадам', politeness: 'Сыпайылық' } as Record<string, string>,
  },
}

const tone = (v: number) => (v >= 8 ? 'text-emerald-700' : v >= 6 ? 'text-amber-700' : 'text-red-600')

export function AiScoringPanel() {
  const { locale } = useLocale()
  const tx = TEXT[locale === 'kk' ? 'kk' : 'ru']
  const [days, setDays] = useState(7)
  const [report, setReport] = useState<Report | null>(null)

  useEffect(() => {
    fetch(`/api/ai/scores?days=${days}`).then((r) => (r.ok ? r.json() : null)).then(setReport).catch(() => null)
  }, [days])

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Sparkles className="size-5 text-primary" />{tx.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{tx.subtitle}</p>
        </div>
        <div className="flex gap-1">
          {[7, 30].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`rounded-full px-3 py-1 text-xs font-semibold ${days === d ? 'bg-ink text-ink-foreground' : 'border border-border'}`}>{tx.days(d)}</button>
          ))}
        </div>
      </div>

      {report && report.managers.length === 0 && <p className="mt-4 text-sm text-muted-foreground">{tx.empty}</p>}

      {report && report.managers.length > 0 && (
        <>
          <div className="mt-4 overflow-x-auto">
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
