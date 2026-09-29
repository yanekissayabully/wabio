import * as Sentry from '@sentry/nextjs'

// Мониторинг ошибок на клиенте (браузере). Без DSN (переменная ещё не
// задана — ждёт, пока заведём аккаунт Sentry) SDK просто ничего никуда не
// шлёт, ошибок не кидает — безопасно держать задеплоенным и до этого момента.
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.1,
  // На старте, пока клиентов немного, полезнее видеть все ошибки, чем экономить квоту.
  replaysOnErrorSampleRate: 1.0,
  replaysSessionSampleRate: 0,
  integrations: [Sentry.replayIntegration()],
})
