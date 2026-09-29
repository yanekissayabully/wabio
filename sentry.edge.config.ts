import * as Sentry from '@sentry/nextjs'

// Мониторинг ошибок в edge-рантайме (middleware) — отдельный конфиг,
// у edge свои ограничения рантайма, не может переиспользовать server-конфиг.
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.1,
})
