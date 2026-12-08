'use client'

import { useEffect, useRef, useState } from 'react'
import { X, Plus } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

export type TagT = { id: string; name: string; color: string }

// Переиспользуемый пикер тегов — используется и в карточке сделки, и в
// карточке контакта. endpoint — например /api/deals/{id}/tags — POST с
// {name} заводит новый тег на лету или переиспользует существующий из
// каталога компании, DELETE на endpoint/{tagId} снимает тег с этой сущности
// (сам тег в каталоге компании остаётся).
export function TagPicker({ tags, endpoint, onChanged }: { tags: TagT[]; endpoint: string; onChanged: () => void }) {
  const { t, tr } = useLocale()
  const [allTags, setAllTags] = useState<TagT[]>([])
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch('/api/tags').then((r) => (r.ok ? r.json() : null)).then((d) => d && setAllTags(d.tags))
  }, [])

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const attachedIds = new Set(tags.map((t) => t.id))
  const q = input.trim().toLowerCase()
  const suggestions = allTags.filter((t) => !attachedIds.has(t.id) && t.name.toLowerCase().includes(q))
  const exactExists = allTags.some((t) => t.name.toLowerCase() === q)

  async function attach(nameOrTag: string | TagT) {
    setError('')
    const body = typeof nameOrTag === 'string' ? { name: nameOrTag } : { tagId: nameOrTag.id }
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const json = await res.json().catch(() => null)
    if (!res.ok) { setError(tr(json?.message) || t('tagPicker.addFailed')); return }
    setInput('')
    onChanged()
  }

  async function detach(tagId: string) {
    await fetch(`${endpoint}/${tagId}`, { method: 'DELETE' })
    onChanged()
  }

  return (
    <div ref={boxRef} className="relative">
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((t) => (
          <span key={t.id} className="flex items-center gap-1 rounded-full py-1 pl-2.5 pr-1.5 text-[11px] font-semibold text-white" style={{ backgroundColor: t.color }}>
            {t.name}
            <button onClick={() => detach(t.id)} className="grid size-3.5 place-items-center rounded-full transition hover:bg-black/20"><X className="size-2.5" /></button>
          </span>
        ))}
        <button onClick={() => setOpen((v) => !v)} className="grid size-6 place-items-center rounded-full border border-dashed border-border text-muted-foreground transition hover:border-primary hover:text-primary">
          <Plus className="size-3" />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 top-8 z-20 w-56 rounded-2xl border border-border bg-card p-2.5 shadow-xl">
          <input
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && input.trim()) attach(input.trim()) }}
            placeholder={t('tagPicker.namePlaceholder')}
            className="h-8 w-full rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
          />
          {error && <p className="mt-1 text-[11px] text-red-600">{error}</p>}
          <div className="mt-1.5 flex max-h-32 flex-col gap-0.5 overflow-y-auto">
            {suggestions.map((t) => (
              <button key={t.id} onClick={() => attach(t)} className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-left text-xs hover:bg-muted">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: t.color }} />
                <span className="truncate">{t.name}</span>
              </button>
            ))}
            {q && !exactExists && (
              <button onClick={() => attach(input.trim())} className="rounded-lg px-2 py-1 text-left text-xs font-medium text-primary hover:bg-muted">
                {t('tagPicker.create', { name: input.trim() })}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
