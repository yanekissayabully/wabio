'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Circle, ChevronRight, Rocket, X } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Step = { key: string; done: boolean; href: string }

const TEXT = {
  ru: {
    title: 'Запуск Wabio',
    progress: (d: number, t: number) => `Готово ${d} из ${t}`,
    hide: 'Скрыть',
    steps: {
      channel: ['Подключите канал', 'WhatsApp, Instagram или Telegram — сюда придут сообщения клиентов'],
      catalog: ['Добавьте товары и цены', 'Списком за минуту: из каталога берут цены сделки, счета и AI-продавец'],
      team: ['Пригласите команду', 'Менеджеры получат свои чаты и уведомления'],
      knowledge: ['Расскажите AI о компании', 'Услуги, цены, адрес, график — по ним AI пишет ответы'],
      agent: ['Включите AI-продавца', 'Он ответит клиентам ночью и в выходные, а горячих передаст вам'],
      automation: ['Настройте первую автоматизацию', 'Например: договор подписан → сделка в «Оплата»'],
      requisites: ['Заполните реквизиты', 'БИН нужен для проверки чеков Kaspi, плюс счета и договоры из чата'],
      document: ['Отправьте первый документ', 'В чате с клиентом — кнопка «Документ»'],
      app: ['Поставьте приложение', 'Например, онлайн-запись: клиенты записываются сами по ссылке'],
    } as Record<string, [string, string]>,
  },
  kk: {
    title: 'Wabio-ны іске қосу',
    progress: (d: number, t: number) => `${t} ішінен ${d} дайын`,
    hide: 'Жасыру',
    steps: {
      channel: ['Арна қосыңыз', 'WhatsApp, Instagram немесе Telegram — клиенттердің хаттары осында келеді'],
      catalog: ['Тауарлар мен бағаларды қосыңыз', 'Бір минутта тізіммен: мәмілелер, шоттар және AI-сатушы бағаны каталогтан алады'],
      team: ['Команданы шақырыңыз', 'Менеджерлер өз чаттары мен хабарламаларын алады'],
      knowledge: ['AI-ға компания туралы айтыңыз', 'Қызметтер, бағалар, мекенжай, кесте — AI жауапты солар бойынша жазады'],
      agent: ['AI-сатушыны қосыңыз', 'Түнде және демалыста клиенттерге жауап береді, ыстықтарын сізге береді'],
      automation: ['Алғашқы автоматтандыруды баптаңыз', 'Мысалы: шарт қол қойылды → мәміле «Төлем» кезеңіне'],
      requisites: ['Деректемелерді толтырыңыз', 'БСН Kaspi чектерін тексеру үшін керек, сонымен бірге чаттан шот пен шарт'],
      document: ['Алғашқы құжатты жіберіңіз', 'Клиентпен чатта — «Құжат» батырмасы'],
      app: ['Қосымша орнатыңыз', 'Мысалы, онлайн-жазылу: клиенттер сілтеме арқылы өздері жазылады'],
    } as Record<string, [string, string]>,
  },
  en: {
    title: 'Set up Wabio',
    progress: (d: number, t: number) => `${d} of ${t} done`,
    hide: 'Hide',
    steps: {
      channel: ['Connect a channel', 'Connect WhatsApp, Instagram, or Telegram to receive customer messages here'],
      catalog: ['Add products and prices', 'Paste a list in a minute: deals, invoices, and the AI sales agent take prices from the catalog'],
      team: ['Invite your team', 'Managers will get their own chats and notifications'],
      knowledge: ['Tell AI about your company', 'AI uses your services, prices, address, and hours to write replies'],
      agent: ['Enable the AI sales agent', 'It will reply to customers at night and on weekends, and pass hot leads to you'],
      automation: ['Set up your first automation', 'For example: contract signed → move deal to “Payment”'],
      requisites: ['Add your company details', 'Your BIN lets Wabio verify Kaspi receipts; details also go on invoices and contracts'],
      document: ['Send your first document', 'In a customer chat, select “Document”'],
      app: ['Add an app', 'For example, online booking lets customers book themselves using a link'],
    } as Record<string, [string, string]>,
  },
}

const HIDE_KEY = 'wabio.onboarding.hidden'

// Чек-лист запуска наверху «Сегодня» (владелец и админ): исчезает сам, когда всё сделано, или по «Скрыть».
export function OnboardingChecklist() {
  const { locale } = useLocale()
  const tx = TEXT[locale]
  const [steps, setSteps] = useState<Step[] | null>(null)
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    try { setHidden(localStorage.getItem(HIDE_KEY) === '1') } catch { setHidden(false) }
    fetch('/api/onboarding').then((r) => (r.ok ? r.json() : null)).then((d) => setSteps(d?.steps ?? [])).catch(() => null)
  }, [])

  if (!steps || steps.length === 0 || hidden) return null
  const done = steps.filter((s) => s.done).length
  if (done === steps.length) return null
  const next = steps.find((s) => !s.done)

  return (
    <section className="rounded-[28px] border border-primary/20 bg-primary/5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-display text-lg font-semibold"><Rocket className="size-5 text-primary" />{tx.title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{tx.progress(done, steps.length)}</p>
        </div>
        <button onClick={() => { try { localStorage.setItem(HIDE_KEY, '1') } catch {} setHidden(true) }} className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted"><X className="size-3.5" />{tx.hide}</button>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-primary/15"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <ul className="mt-3 grid grid-cols-1 gap-1 md:grid-cols-2">
        {steps.map((s) => {
          const [title, hint] = tx.steps[s.key] ?? [s.key, '']
          return (
            <li key={s.key}>
              <a href={s.href} className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 transition ${s.done ? 'opacity-60' : 'hover:bg-card'} ${s === next ? 'bg-card shadow-sm' : ''}`}>
                {s.done ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" /> : <Circle className="size-5 shrink-0 text-muted-foreground" />}
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-semibold ${s.done ? 'line-through' : ''}`}>{title}</span>
                  {!s.done && <span className="block truncate text-xs text-muted-foreground">{hint}</span>}
                </span>
                {!s.done && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
