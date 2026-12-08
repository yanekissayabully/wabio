'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Cookie } from 'lucide-react'

const STORAGE_KEY = 'wabio-cookie-consent'

// Баннер согласия на cookies — только на маркетинговом сайте (не в /inbox,
// туда посетитель попадает уже залогиненным, вопрос согласия там неуместен).
// Технически сайт сейчас не ставит ничего, кроме сессионных cookies при входе
// (Vercel Analytics — без cookies по умолчанию) — но баннер даёт явное место,
// откуда потом включать необязательные (аналитика/маркетинг), не переделывая
// разметку, плюс это ожидаемый элемент у любого реального SaaS-сайта.
const TEXT = {
  kk: { text: 'Біз сайттың жұмысы және сервисті жақсарту үшін cookie файлдарын пайдаланамыз. Толығырақ — ', policy: 'Құпиялылық саясатында', necessary: 'Тек қажеттілері', accept: 'Қабылдау', privacyHref: '/kk/privacy' },
  ru: { text: 'Мы используем файлы cookie для работы сайта и улучшения сервиса. Подробнее — в ', policy: 'Политике конфиденциальности', necessary: 'Только необходимые', accept: 'Принять', privacyHref: '/privacy' },
  en: { text: 'We use cookies to run the site and improve the service. Learn more in our ', policy: 'Privacy Policy', necessary: 'Necessary only', accept: 'Accept', privacyHref: '/en/privacy' },
}

export function CookieConsent({locale='ru'}: {locale?: 'ru' | 'kk' | 'en'}) {
  const [visible, setVisible] = useState(false)
  const t = TEXT[locale]

  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setVisible(true)
    } catch {
      // localStorage недоступен (приватный режим) — не показываем баннер,
      // чтобы не зависал на экране без возможности сохранить выбор
    }
  }, [])

  function choose(value: 'accepted' | 'necessary') {
    try { localStorage.setItem(STORAGE_KEY, value) } catch {}
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 p-4 md:p-6" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
      <div className="mx-auto flex max-w-3xl flex-col gap-4 rounded-[24px] border border-border bg-card p-5 shadow-2xl md:flex-row md:items-center md:gap-6 md:p-6">
        <div className="hidden shrink-0 place-items-center rounded-2xl bg-primary/15 p-3 text-primary md:grid">
          <Cookie className="size-5" />
        </div>
        <p className="flex-1 text-sm leading-6 text-muted-foreground">
          {t.text}
          <Link href={t.privacyHref} className="font-semibold text-foreground underline underline-offset-2 hover:text-primary">{t.policy}</Link>.
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            onClick={() => choose('necessary')}
            className="h-10 flex-1 rounded-full border border-border px-4 text-sm font-semibold transition hover:bg-muted md:flex-none"
          >
            {t.necessary}
          </button>
          <button
            onClick={() => choose('accepted')}
            className="h-10 flex-1 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-[0_10px_28px_-12px_var(--primary)] transition hover:brightness-110 active:scale-[0.97] md:flex-none"
          >
            {t.accept}
          </button>
        </div>
      </div>
    </div>
  )
}
