'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, MessageSquareText } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

export type TemplateT = { id: string; name: string; displayName: string | null; language: string; body: string | null; status: string; variableLabels?: string[] }
type SnippetT = { id: string; title: string; body: string }
export type QuickReplyPick = { kind: 'snippet'; body: string } | { kind: 'template'; template: TemplateT }

// Пикер "/шаблон" в композере чата — раньше единственным способом отправить
// шаблон была массовая рассылка из Настроек, из самого диалога это было
// физически невозможно. Показывает и одобренные WABA-шаблоны (требуют
// модерации Meta, работают вне 24-часового окна), и обычные заготовки
// текста (без модерации, обычное сообщение — только внутри окна).
// templatesOnly — окно 24 ч закрыто: заготовки (обычный текст) WhatsApp не пропустит, показываем только одобренные шаблоны.
export function QuickRepliesPicker({ query, onPick, onClose, templatesOnly = false }: { query: string; onPick: (pick: QuickReplyPick) => void; onClose: () => void; templatesOnly?: boolean }) {
  const { t, tr } = useLocale()
  const boxRef = useRef<HTMLDivElement>(null)

  // Esc и клик мимо закрывают пикер. Клик по самой кнопке-переключателю (data-quick-toggle) она обрабатывает сама.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (!target || boxRef.current?.contains(target) || target.closest('[data-quick-toggle]')) return
      onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown) }
  }, [onClose])
  const [templates, setTemplates] = useState<TemplateT[]>([])
  const [snippets, setSnippets] = useState<SnippetT[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    Promise.all([fetch('/api/templates'), fetch('/api/snippets')]).then(async ([tRes, sRes]) => {
      if (tRes.ok) setTemplates((await tRes.json()).templates.filter((t: TemplateT) => t.status === 'APPROVED'))
      if (sRes.ok) setSnippets((await sRes.json()).snippets)
      setLoaded(true)
    })
  }, [])

  const q = query.trim().toLowerCase()
  const filteredTemplates = useMemo(
    () => templates.filter((tpl) => !q || (tpl.displayName || tpl.name).toLowerCase().includes(q)),
    [templates, q],
  )
  const filteredSnippets = useMemo(
    () => (templatesOnly ? [] : snippets.filter((s) => !q || s.title.toLowerCase().includes(q))),
    [snippets, q, templatesOnly],
  )
  const noApproved = loaded && templatesOnly && templates.length === 0
  const nothing = loaded && !noApproved && filteredTemplates.length === 0 && filteredSnippets.length === 0

  return (
    <div ref={boxRef} className="absolute bottom-full left-0 right-0 z-30 mb-2 max-h-72 overflow-y-auto rounded-2xl border border-border bg-card p-2 shadow-xl">
      {!loaded && <p className="p-3 text-sm text-muted-foreground">{t('quickReplies.loading')}</p>}
      {templatesOnly && loaded && !noApproved && <p className="px-2 py-1 text-xs text-amber-700">{tr("Окно 24 ч закрыто — WhatsApp пропустит только одобренный шаблон Meta.")}</p>}
      {noApproved && (
        <div className="p-3 text-sm">
          <p className="font-medium">{tr("Нет одобренных шаблонов Meta")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{tr("Вне окна 24 ч WhatsApp доставит только шаблон, одобренный Meta. Создайте шаблон и отправьте на модерацию — обычно это занимает от нескольких минут до суток.")}</p>
          <a href="/inbox?tab=templates" className="mt-2 inline-block rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">{tr("Создать шаблон")}</a>
        </div>
      )}
      {nothing && <p className="p-3 text-sm text-muted-foreground">{t('quickReplies.empty')}</p>}
      {filteredTemplates.length > 0 && (
        <div className="mb-1">
          <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('quickReplies.templatesGroup')}</p>
          {filteredTemplates.map((tpl) => (
            <button key={tpl.id} onClick={() => onPick({ kind: 'template', template: tpl })} className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-muted">
              <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{tpl.displayName || tpl.name}</span>
                {tpl.body && <span className="block truncate text-xs text-muted-foreground">{tpl.body}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
      {filteredSnippets.length > 0 && (
        <div>
          <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('quickReplies.snippetsGroup')}</p>
          {filteredSnippets.map((s) => (
            <button key={s.id} onClick={() => onPick({ kind: 'snippet', body: s.body })} className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-muted">
              <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{s.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{s.body}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <button onClick={onClose} className="mt-1 w-full rounded-xl px-2.5 py-1.5 text-center text-xs text-muted-foreground transition hover:bg-muted">{t('quickReplies.close')}</button>
    </div>
  )
}
