'use client'

import { useState } from 'react'
import { Send, X } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { extractTemplateVariables, guessAutoFillValue } from '@/lib/templates'
import type { TemplateT } from '@/components/quick-replies-picker'

type ContactHint = { name?: string | null; waId?: string | null; companyName?: string | null }

// Показывается, когда выбранный в /шаблон шаблон содержит {{1}}, {{2}}… —
// до этого их просто некуда было вписать: рассылка слала шаблон "как есть",
// без параметров, и Meta отклоняла саму отправку. Если у переменных есть
// понятные подписи ({{Имя}}, {{Номер}} при создании) — показываем их вместо
// голых номеров, и для известных подписей сразу подставляем значение из
// карточки контакта (менеджер может поправить руками перед отправкой).
export function TemplateVariablesForm({ template, contact, sending, submitLabel, onSend, onCancel }: { template: TemplateT; contact: ContactHint; sending: boolean; submitLabel?: string; onSend: (variables: string[]) => void; onCancel: () => void }) {
  const { t, tr } = useLocale()
  const numbers = extractTemplateVariables(template.body)
  const labels = template.variableLabels ?? []
  const [values, setValues] = useState<string[]>(() => numbers.map((_, i) => (labels[i] ? guessAutoFillValue(labels[i], contact) : '')))
  const allFilled = values.every((v) => v.trim().length > 0)

  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-semibold">{template.displayName || template.name}</p>
        <button onClick={onCancel} aria-label={tr("Закрыть")} className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted"><X className="size-3.5" /></button>
      </div>
      {template.body && <p className="mb-3 whitespace-pre-wrap rounded-lg bg-muted p-2.5 text-xs text-muted-foreground">{template.body}</p>}
      <div className="flex flex-col gap-2">
        {numbers.map((n, i) => (
          <label key={n} className="flex flex-col gap-1">
            {labels[i] && <span className="text-[11px] font-medium text-muted-foreground">{labels[i]}</span>}
            <input
              value={values[i]}
              onChange={(e) => setValues((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
              placeholder={labels[i] || t('quickReplies.variablePlaceholder', { n: String(n) })}
              className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
          </label>
        ))}
      </div>
      <button
        onClick={() => onSend(values)}
        disabled={sending || !allFilled}
        className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50"
      >
        <Send className="size-3.5" />{sending ? t('quickReplies.sending') : (submitLabel ?? t('quickReplies.send'))}
      </button>
    </div>
  )
}
