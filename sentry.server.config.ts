import * as Sentry from '@sentry/nextjs'

// Мониторинг ошибок на сервере (API-роуты, вебхук, server actions) — здесь
// как раз то, что раньше узнавали только по скриншоту от пользователя.
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.1,
})
