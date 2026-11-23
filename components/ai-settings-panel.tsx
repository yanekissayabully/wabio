'use client'

import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Data = {
  settings: { enabled: boolean; knowledge: string; tone: string; monthlyLimitUsd: number }
  usage: { costUsd: number; requests: number }
  configured: boolean
}

const TEXT = {
  ru: {
    title: 'AI-помощник',
    subtitle: 'Черновики ответов, сводка переписки и расшифровка голосовых. AI никогда не пишет клиенту сам — только предлагает.',
    notConfigured: 'AI ещё не подключён на сервере. Напишите в поддержку.',
    enabled: 'AI включён',
    tone: 'Тон ответов',
    tones: { business: 'Деловой — вежливо и по делу', friendly: 'Дружелюбный — тепло и просто', brief: 'Краткий — только суть' } as Record<string, string>,
    knowledge: 'Что AI должен знать о компании',
    knowledgeHint: 'Только то, чего нет в CRM: гарантия, сроки, доставка, оплата, адрес, график работы. До 4000 символов.',
    placeholder: 'Например: доставка по Алматы бесплатно от 30 000 ₸, по Казахстану — Kazpost 3–5 дней. Оплата Kaspi или наличными. Гарантия 12 месяцев.',
    save: 'Сохранить',
    saved: 'Сохранено',
    usage: (cost: string, limit: string, n: number) => `В этом месяце: $${cost} из $${limit} · запросов: ${n}. Лимит обновляется 1-го числа.`,
  },
  kk: {
    title: 'AI-көмекші',
    subtitle: 'Жауап жобалары, хат алмасу түйіндемесі және дауыстық хабарламаларды мәтінге айналдыру. AI клиентке өзі ешқашан жазбайды — тек ұсынады.',
    notConfigured: 'AI серверде әлі қосылмаған. Қолдау қызметіне жазыңыз.',
    enabled: 'AI қосулы',
    tone: 'Жауап үні',
    tones: { business: 'Іскерлік — сыпайы әрі нақты', friendly: 'Достық — жылы әрі қарапайым', brief: 'Қысқа — тек мәні' } as Record<string, string>,
    knowledge: 'AI компания туралы не білуі керек',
    knowledgeHint: 'CRM-де жоқ мәліметтер ғана: кепілдік, мерзімдер, жеткізу, төлем, мекенжай, жұмыс уақыты. 4000 таңбаға дейін.',
    placeholder: 'Мысалы: Алматы бойынша 30 000 ₸-ден бастап жеткізу тегін, Қазақстан бойынша — Kazpost 3–5 күн. Kaspi немесе қолма-қол төлем. Кепілдік 12 ай.',
    save: 'Сақтау',
    saved: 'Сақталды',
    usage: (cost: string, limit: string, n: number) => `Осы айда: $${cost} / $${limit} · сұраулар: ${n}. Лимит айдың 1-інде жаңарады.`,
  },
}

export function AiSettingsPanel() {
  const { locale } = useLocale()
  const tx = TEXT[locale === 'kk' ? 'kk' : 'ru']
  const [data, setData] = useState<Data | null>(null)
  const [enabled, setEnabled] = useState(true)
  const [tone, setTone] = useState('business')
  const [knowledge, setKnowledge] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  useEffect(() => {
    fetch('/api/ai/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Data | null) => {
        if (!d) return
        setData(d)
        setEnabled(d.settings.enabled)
        setTone(d.settings.tone)
        setKnowledge(d.settings.knowledge)
      })
      .catch(() => null)
  }, [])

  async function save() {
    setStatus('saving')
    const res = await fetch('/api/ai/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, tone, knowledge }) }).catch(() => null)
    setStatus(res?.ok ? 'saved' : 'error')
  }

  if (!data) return null
  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Sparkles className="size-5 text-primary" />{tx.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{tx.subtitle}</p>
      {!data.configured && <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{tx.notConfigured}</p>}

      <label className="mt-5 flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4" />
        {tx.enabled}
      </label>

      <p className="mt-5 text-sm font-medium">{tx.tone}</p>
      <div className="mt-2 flex flex-col gap-1.5">
        {Object.entries(tx.tones).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 text-sm">
            <input type="radio" name="ai-tone" checked={tone === key} onChange={() => setTone(key)} className="size-4" />
            {label}
          </label>
        ))}
      </div>

      <p className="mt-5 text-sm font-medium">{tx.knowledge}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{tx.knowledgeHint}</p>
      <textarea
        value={knowledge}
        onChange={(e) => { setKnowledge(e.target.value.slice(0, 4000)); setStatus('idle') }}
        rows={6}
        placeholder={tx.placeholder}
        className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
      />
      <p className="mt-1 text-right text-[11px] text-muted-foreground">{knowledge.length} / 4000</p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{tx.usage(data.usage.costUsd.toFixed(2), data.settings.monthlyLimitUsd.toFixed(0), data.usage.requests)}</p>
        <button onClick={save} disabled={status === 'saving'} className="h-10 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {status === 'saved' ? tx.saved : tx.save}
        </button>
      </div>
    </div>
  )
}
