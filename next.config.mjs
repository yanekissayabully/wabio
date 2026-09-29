import { withSentryConfig } from '@sentry/nextjs/config'

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

// org/project/authToken не заданы — сборка карт исходников (читаемые стек-трейсы
// в самой Sentry, а не минифицированный код) просто пропускается, сам сбор
// ошибок в рантайме от этого не зависит и работает без них.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
  widenClientFileUpload: true,
})
