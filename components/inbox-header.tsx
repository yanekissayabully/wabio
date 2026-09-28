'use client'

import { useLocale } from '@/lib/i18n/context'

// Переключатель языка и кнопка выхода переехали в "Настройки" (и на
// мобильном, и на десктопе) — пользователь попросил не держать их в шапке.
export function InboxHeader({ companyName, companyCode, email }: { companyName: string; companyCode: string; email: string }) {
  const { t } = useLocale()
  return (
    <div className="min-w-0">
      <h1 className="font-display text-2xl font-semibold">{t('app.title')}</h1>
      <p className="mt-1 truncate text-sm text-muted-foreground">{companyName} · <span className="font-mono">{companyCode}</span> · {email}</p>
    </div>
  )
}
