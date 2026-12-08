'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, Check, Loader2 } from 'lucide-react'

type Locale = 'ru' | 'kk' | 'en'

const TEXT = {
  ru: {
    name: 'Имя', company: 'Компания', email: 'Email', phone: 'Телефон или WhatsApp', message: 'Что хотите улучшить',
    submitPartner: 'Отправить заявку', submitContact: 'Отправить сообщение',
    note: 'Ответим в рабочее время в течение дня — в WhatsApp или на почту.',
    needContact: 'Укажите телефон или email, чтобы мы могли ответить',
    failed: 'Не получилось отправить. Напишите нам на crmbolat@outlook.com',
    tooMany: 'Слишком много заявок подряд — попробуйте через час',
    done: 'Заявка отправлена. Скоро свяжемся!',
  },
  kk: {
    name: 'Аты', company: 'Компания', email: 'Email', phone: 'Телефон немесе WhatsApp', message: 'Нені жақсартқыңыз келеді',
    submitPartner: 'Өтінім жіберу', submitContact: 'Хабарлама жіберу',
    note: 'Жұмыс уақытында бір күн ішінде WhatsApp немесе пошта арқылы жауап береміз.',
    needContact: 'Жауап беруіміз үшін телефон немесе email көрсетіңіз',
    failed: 'Жіберу мүмкін болмады. Бізге crmbolat@outlook.com поштасына жазыңыз',
    tooMany: 'Өтінім тым көп — бір сағаттан кейін қайталаңыз',
    done: 'Өтінім жіберілді. Жақында хабарласамыз!',
  },
  en: {
    name: 'Name', company: 'Company', email: 'Email', phone: 'Phone or WhatsApp', message: 'What would you like to improve',
    submitPartner: 'Send application', submitContact: 'Send message',
    note: 'We reply within a business day — on WhatsApp or by email.',
    needContact: 'Please add a phone number or email so we can reply',
    failed: 'Could not send. Please email us at crmbolat@outlook.com',
    tooMany: 'Too many requests in a row — please try again in an hour',
    done: 'Sent. We will be in touch soon!',
  },
}

const input = 'h-12 w-full rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30'

// Форма заявки на публичном сайте (/contact, /partners). Отправка — /api/site-lead: заявка сохраняется
// и приходит письмом команде Wabio, видна в /admin.
export function SiteLeadForm({ partner = false, locale = 'ru' }: { partner?: boolean; locale?: Locale }) {
  const t = TEXT[locale]
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')
  // До загрузки скрипта кнопка неактивна: иначе браузер отправил бы форму сам, GET-запросом с телефоном в адресе.
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = Object.fromEntries(Array.from(form.entries()).map(([k, v]) => [k, String(v).trim()]))
    if (!data.phone && !data.email) return setError(t.needContact)
    setError('')
    setState('sending')
    const res = await fetch('/api/site-lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, kind: partner ? 'partner' : 'contact', locale, page: location.pathname }),
    }).catch(() => null)
    if (res?.ok) return setState('done')
    setState('idle')
    setError(res?.status === 429 ? t.tooMany : t.failed)
  }

  if (state === 'done') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-[28px] border border-border/70 bg-card p-10 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-primary/15 text-primary"><Check className="size-6" /></span>
        <p className="font-semibold">{t.done}</p>
      </div>
    )
  }

  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      <input name={name} className={input} maxLength={200} {...props} />
    </label>
  )

  return (
    <form onSubmit={onSubmit} method="post" className="flex flex-col gap-4 rounded-[28px] border border-border/70 bg-card p-6 md:p-8">
      {field('name', t.name, { required: true, autoComplete: 'name' })}
      {partner && field('company', t.company, { autoComplete: 'organization' })}
      {field('phone', t.phone, { type: 'tel', autoComplete: 'tel', inputMode: 'tel' })}
      {field('email', t.email, { type: 'email', autoComplete: 'email' })}
      {!partner && (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t.message}
          <textarea name="message" rows={4} maxLength={3000} className="rounded-xl border border-border bg-background p-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
        </label>
      )}
      {/* Ловушка для ботов: человек это поле не видит и не заполняет. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <button type="submit" disabled={!ready || state === 'sending'} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-60">
        {partner ? t.submitPartner : t.submitContact}
        {state === 'sending' ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
      </button>
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : <p className="text-xs text-muted-foreground">{t.note}</p>}
    </form>
  )
}
