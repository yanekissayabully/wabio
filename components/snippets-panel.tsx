'use client'

import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Snippet = { id: string; title: string; body: string }

// Обычные заготовки текста — в отличие от шаблонов, не идут в Meta на
// модерацию: подходят для частых ответов, которые не нужно официально
// одобрять (работают как обычное сообщение — значит только внутри
// 24-часового окна, в отличие от WABA-шаблонов).
export function SnippetsPanel() {
  const { t } = useLocale()
  const [snippets, setSnippets] = useState<Snippet[]>([])
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)

  async function load() {
    const res = await fetch('/api/snippets')
    if (res.ok) setSnippets((await res.json()).snippets)
  }
  useEffect(() => { load() }, [])

  async function create() {
    setSaving(true)
    try {
      const res = await fetch('/api/snippets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, body }) })
      if (res.ok) { setTitle(''); setBody(''); setOpen(false); load() }
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: string) {
    await fetch(`/api/snippets/${id}`, { method: 'DELETE' })
    setSnippets((prev) => prev.filter((s) => s.id !== id))
  }

  return (
    <div className="rounded-[28px] border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-display text-base font-semibold">{t('snippets.title')}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{t('snippets.desc')}</p>
        </div>
        <button onClick={() => setOpen((v) => !v)} title={t('snippets.new')} className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition active:scale-[0.95]">
          <Plus className="size-3.5" />
        </button>
      </div>

      {open && (
        <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-border p-4">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('snippets.titlePlaceholder')} className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('snippets.bodyPlaceholder')} rows={3} className="rounded-lg border border-border bg-background p-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
          <button onClick={create} disabled={saving || !title.trim() || !body.trim()} className="h-10 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
            {saving ? t('snippets.saving') : t('snippets.save')}
          </button>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-2">
        {snippets.length === 0 && <p className="text-sm text-muted-foreground">{t('snippets.none')}</p>}
        {snippets.map((s) => (
          <div key={s.id} className="flex items-start justify-between gap-2 rounded-xl border border-border px-4 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="truncate font-medium">{s.title}</p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{s.body}</p>
            </div>
            <button onClick={() => remove(s.id)} title={t('snippets.delete')} className="shrink-0 rounded-full p-1.5 text-muted-foreground transition hover:bg-red-50 hover:text-red-600">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
