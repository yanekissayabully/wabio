'use client'

import { useEffect, useState } from 'react'
import { Sparkles, KeyRound } from 'lucide-react'
import { AiSetupWizard } from '@/components/ai-setup-wizard'
import { useLocale } from '@/lib/i18n/context'

type Data = {
  settings: { enabled: boolean; autoFill: boolean; knowledge: string; tone: string; monthlyLimitUsd: number; hasOwnKey: boolean; apiKeyLast4: string | null }
  usage: { costUsd: number; requests: number }
  configured: boolean
  platformKey?: boolean
  dealCount: number
}

const TEXT = {
  ru: {
    title: 'AI-помощник',
    subtitle: 'Черновики ответов, сводка переписки и расшифровка голосовых. AI никогда не пишет клиенту сам — только предлагает.',
    notConfigured: 'AI работает на ключе OpenAI вашей компании. Подключите его ниже — это пара минут, после этого появятся черновики, сводки, расшифровка голосовых и AI-продавец.',
    enabled: 'AI включён',
    autoFill: 'Автозаполнение карточек',
    autoFillHint: 'Раз в 10 минут AI читает новые сообщения клиентов и сам заполняет пустые поля сделки и контакта: сумму, адрес, дату, способ оплаты и ваши доп. поля. То, что заполнил менеджер, не меняет. Обычно меньше цента за разбор одного чата.',
    tone: 'Тон ответов',
    tones: { business: 'Деловой — вежливо и по делу', friendly: 'Дружелюбный — тепло и просто', brief: 'Краткий — только суть' } as Record<string, string>,
    knowledge: 'Что AI должен знать о компании',
    knowledgeHint: 'Только то, чего нет в CRM: гарантия, сроки, доставка, оплата, адрес, график работы. До 4000 символов.',
    placeholder: 'Например: доставка по Алматы бесплатно от 30 000 ₸, по Казахстану — Kazpost 3–5 дней. Оплата Kaspi или наличными. Гарантия 12 месяцев.',
    save: 'Сохранить',
    saved: 'Сохранено',
    usage: (cost: string, limit: string, n: number) => `В этом месяце: $${cost} из $${limit} · запросов: ${n}. Лимит обновляется 1-го числа.`,
    ownUsage: (cost: string, n: number) => `Работает на вашем ключе OpenAI: оценка расхода в этом месяце $${cost} · запросов: ${n}. Наш лимит не действует.`,
    ownKey: 'Ключ OpenAI',
    ownKeyHint: 'Создайте ключ на platform.openai.com → API keys и пополните там баланс. Запросы идут с вашего ключа, за них вы платите OpenAI напрямую по их тарифам — Wabio за AI ничего не берёт. Ключ хранится в зашифрованном виде и никому не показывается.',
    ownKeyActive: (last4: string) => `Подключён ключ …${last4}`,
    keyPlaceholder: 'sk-…',
    connect: 'Подключить',
    checking: 'Проверяю…',
    remove: 'Отключить ключ',
  },
  kk: {
    title: 'AI-көмекші',
    subtitle: 'Жауап жобалары, хат алмасу түйіндемесі және дауыстық хабарламаларды мәтінге айналдыру. AI клиентке өзі ешқашан жазбайды — тек ұсынады.',
    notConfigured: 'AI компанияңыздың OpenAI кілтімен жұмыс істейді. Оны төменде қосыңыз — бірнеше минут қана, содан кейін жауап жобалары, түйіндемелер, дауыстық хабарламаларды мәтінге айналдыру және AI-сатушы қолжетімді болады.',
    enabled: 'AI қосулы',
    autoFill: 'Карточкаларды автоматты толтыру',
    autoFillHint: 'AI 10 минут сайын клиенттердің жаңа хабарламаларын оқып, мәміле мен контактінің бос өрістерін өзі толтырады: сома, мекенжай, күн, төлем тәсілі және сіздің қосымша өрістеріңіз. Менеджер толтырғанын өзгертпейді. Бір чатты талдау әдетте бір центтен аз тұрады.',
    tone: 'Жауап үні',
    tones: { business: 'Іскерлік — сыпайы әрі нақты', friendly: 'Достық — жылы әрі қарапайым', brief: 'Қысқа — тек мәні' } as Record<string, string>,
    knowledge: 'AI компания туралы не білуі керек',
    knowledgeHint: 'CRM-де жоқ мәліметтер ғана: кепілдік, мерзімдер, жеткізу, төлем, мекенжай, жұмыс уақыты. 4000 таңбаға дейін.',
    placeholder: 'Мысалы: Алматы бойынша 30 000 ₸-ден бастап жеткізу тегін, Қазақстан бойынша — Kazpost 3–5 күн. Kaspi немесе қолма-қол төлем. Кепілдік 12 ай.',
    save: 'Сақтау',
    saved: 'Сақталды',
    usage: (cost: string, limit: string, n: number) => `Осы айда: $${cost} / $${limit} · сұраулар: ${n}. Лимит айдың 1-інде жаңарады.`,
    ownUsage: (cost: string, n: number) => `Сіздің OpenAI кілтіңізбен жұмыс істейді: осы айдағы шығын бағасы $${cost} · сұраулар: ${n}. Біздің лимит қолданылмайды.`,
    ownKey: 'OpenAI кілті',
    ownKeyHint: 'platform.openai.com → API keys бөлімінде кілт жасап, сол жерде балансты толтырыңыз. Сұраулар сіздің кілтіңізден жіберіледі, олар үшін OpenAI-ға олардың тарифтері бойынша тікелей төлейсіз — Wabio AI үшін ақы алмайды. Кілт шифрланған түрде сақталады және ешкімге көрсетілмейді.',
    ownKeyActive: (last4: string) => `…${last4} кілті қосылған`,
    keyPlaceholder: 'sk-…',
    connect: 'Қосу',
    checking: 'Тексерілуде…',
    remove: 'Кілтті ажырату',
  },
  en: {
    title: 'AI assistant',
    subtitle: 'Reply drafts, conversation summaries, and voice message transcription. AI never messages customers on its own — it only makes suggestions.',
    notConfigured: 'AI runs on your company’s own OpenAI key. Connect it below — it takes a couple of minutes, and then reply drafts, summaries, voice transcription and the AI seller become available.',
    enabled: 'AI enabled',
    autoFill: 'Auto-fill cards',
    autoFillHint: 'Every 10 minutes AI reads new customer messages and fills empty deal and contact fields on its own: amount, address, date, payment method and your custom fields. It never changes what a manager entered. Usually under one cent per chat.',
    tone: 'Reply tone',
    tones: { business: 'Professional — polite and to the point', friendly: 'Friendly — warm and casual', brief: 'Brief — just the essentials' } as Record<string, string>,
    knowledge: 'What AI should know about your company',
    knowledgeHint: 'Only details not in your CRM: warranty, timelines, delivery, payment, address, business hours. Up to 4,000 characters.',
    placeholder: 'For example: Free delivery in Almaty on orders over 30,000 ₸; Kazpost delivery across Kazakhstan takes 3–5 days. Pay with Kaspi or cash. 12-month warranty.',
    save: 'Save',
    saved: 'Saved',
    usage: (cost: string, limit: string, n: number) => `This month: $${cost} of $${limit} · requests: ${n}. Limit resets on the 1st.`,
    ownUsage: (cost: string, n: number) => `Using your OpenAI key: estimated spend this month $${cost} · requests: ${n}. Our limit doesn’t apply.`,
    ownKey: 'OpenAI key',
    ownKeyHint: 'Create a key at platform.openai.com → API keys and top up your balance there. Requests go through your key and you pay OpenAI directly at their rates — Wabio charges nothing for AI. The key is encrypted and never shown to anyone.',
    ownKeyActive: (last4: string) => `Key connected …${last4}`,
    keyPlaceholder: 'sk-…',
    connect: 'Connect',
    checking: 'Checking…',
    remove: 'Disconnect key',
  },
}

// Один запрос стоит доли цента: с двумя знаками расход месяцами показывал $0.00.
const usd = (n: number) => (n === 0 ? '0.00' : n < 0.01 ? n.toFixed(4) : n.toFixed(2))

export function AiSettingsPanel() {
  const { locale } = useLocale()
  const tx = TEXT[locale]
  const [data, setData] = useState<Data | null>(null)
  const [enabled, setEnabled] = useState(true)
  const [autoFill, setAutoFill] = useState(false)
  const [tone, setTone] = useState('business')
  const [knowledge, setKnowledge] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [keyInput, setKeyInput] = useState('')
  const [keyBusy, setKeyBusy] = useState(false)
  const [keyError, setKeyError] = useState('')

  // Расход перечитываем после генерации в мастере ниже — иначе счётчик стоит на месте до перезагрузки.
  async function refreshUsage() {
    const d: Data | null = await fetch('/api/ai/settings').then((r) => (r.ok ? r.json() : null)).catch(() => null)
    if (d) setData((cur) => (cur ? { ...cur, usage: d.usage } : d))
  }

  useEffect(() => {
    fetch('/api/ai/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Data | null) => {
        if (!d) return
        setData(d)
        setEnabled(d.settings.enabled)
        setAutoFill(!!d.settings.autoFill)
        setTone(d.settings.tone)
        setKnowledge(d.settings.knowledge)
      })
      .catch(() => null)
  }, [])

  async function save() {
    setStatus('saving')
    const res = await fetch('/api/ai/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, autoFill, tone, knowledge }) }).catch(() => null)
    setStatus(res?.ok ? 'saved' : 'error')
  }

  // Ключ: проверяется на сервере запросом к OpenAI и сохраняется зашифрованным; null — отключить.
  async function saveKey(apiKey: string | null) {
    setKeyBusy(true)
    setKeyError('')
    const res = await fetch('/api/ai/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ apiKey }) }).catch(() => null)
    const body = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok && data) {
      setData({ ...data, configured: data.configured || !!apiKey, settings: { ...data.settings, hasOwnKey: !!apiKey, apiKeyLast4: apiKey ? apiKey.trim().slice(-4) : null } })
      setKeyInput('')
    } else setKeyError(body.message || '')
    setKeyBusy(false)
  }

  if (!data) return null
  return (
    <>
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Sparkles className="size-5 text-primary" />{tx.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{tx.subtitle}</p>
      {!data.configured && <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{tx.notConfigured}</p>}

      <label className="mt-5 flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4" />
        {tx.enabled}
      </label>

      <label className={`mt-3 flex items-start gap-2 text-sm ${data.configured ? '' : 'opacity-50'}`}>
        <input type="checkbox" checked={autoFill} disabled={!data.configured} onChange={(e) => { setAutoFill(e.target.checked); setStatus('idle') }} className="mt-0.5 size-4" />
        <span>
          <span className="font-medium">{tx.autoFill}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{tx.autoFillHint}</span>
        </span>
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
        <p className="text-xs text-muted-foreground">{!data.settings.hasOwnKey && !data.platformKey ? '' : data.settings.hasOwnKey ? tx.ownUsage(usd(data.usage.costUsd), data.usage.requests) : tx.usage(usd(data.usage.costUsd), data.settings.monthlyLimitUsd.toFixed(0), data.usage.requests)}</p>
        <button onClick={save} disabled={status === 'saving'} className="h-10 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {status === 'saved' ? tx.saved : tx.save}
        </button>
      </div>

      <div className="mt-6 border-t border-border pt-5">
        <p className="flex items-center gap-2 text-sm font-medium"><KeyRound className="size-4 text-primary" />{tx.ownKey}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{tx.ownKeyHint}</p>
        {data.settings.hasOwnKey ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{tx.ownKeyActive(data.settings.apiKeyLast4 ?? '')}</span>
            <button onClick={() => saveKey(null)} disabled={keyBusy} className="text-xs font-semibold text-red-600 disabled:opacity-50">{tx.remove}</button>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <input type="password" autoComplete="off" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder={tx.keyPlaceholder} className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-background px-4 text-sm outline-none focus:border-primary" />
            <button onClick={() => saveKey(keyInput)} disabled={keyBusy || !keyInput.trim()} className="h-10 rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-50">{keyBusy ? tx.checking : tx.connect}</button>
          </div>
        )}
        {keyError && <p className="mt-2 text-xs text-red-600">{keyError}</p>}
      </div>
    </div>
    {data.configured && <AiSetupWizard dealCount={data.dealCount} onUsage={refreshUsage} />}
    </>
  )
}
