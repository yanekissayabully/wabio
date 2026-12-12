'use client'

import { useEffect, useState } from 'react'
import { StickyNote, Trash2 } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Note = { id: string; text: string; createdAt: string; author: { id: string; name: string | null; email: string } | null }

// Примечания к сделке — внутренние заметки команды (как в amoCRM), клиент их
// не видит. Та же лента показывается и прямо в переписке — см. inbox-view.tsx.
export function DealNotesPanel({ dealId }: { dealId: string }) {
  const { t, locale } = useLocale()
  const [notes, setNotes] = useState<Note[]>([])
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)

  async function load() {
    const res = await fetch(`/api/deals/${dealId}/notes`)
    if (res.ok) setNotes((await res.json()).notes)
  }

  useEffect(() => { load() }, [dealId])

  async function add() {
    if (!text.trim()) return
    setSaving(true)
    try {
      await fetch(`/api/deals/${dealId}/notes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })
      setText('')
      load()
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id))
    await fetch(`/api/deals/${dealId}/notes/${id}`, { method: 'DELETE' })
  }

  return (
    <div>
      <div className="flex flex-col gap-2">
        {notes.length === 0 && <p className="text-sm text-muted-foreground">{t('dealNotes.none')}</p>}
        {notes.map((n) => (
          <div key={n.id} className="group flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
            <StickyNote className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap text-amber-900">{n.text}</p>
              <p className="mt-1 text-[10px] text-amber-700/70">{(n.author ? n.author.name || n.author.email : t('inbox.system'))} · {new Date(n.createdAt).toLocaleString(INTL_LOCALE[locale])}</p>
            </div>
            <button onClick={() => remove(n.id)} className="block shrink-0 rounded-full p-1 text-amber-700/60 transition hover:bg-amber-100 md:hidden md:group-hover:block">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); add() } }}
          placeholder={t('inbox.notePlaceholder')}
          rows={2}
          className="flex-1 resize-none rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
        <button onClick={add} disabled={saving || !text.trim()} className="self-end rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition active:scale-[0.97] disabled:opacity-50">
          {t('dealNotes.add')}
        </button>
      </div>
    </div>
  )
}
