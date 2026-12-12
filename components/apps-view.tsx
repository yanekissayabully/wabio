'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Copy, Check, Globe, History, Loader2, Sparkles, Trash2, Wand2, Download, ExternalLink, Maximize2, Minimize2 } from 'lucide-react'
import { useEscapeClose } from '@/components/escape-close'
import { MiniAppFrame } from '@/components/mini-app-frame'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Manifest = { publicRead: Record<string, string[]>; publicWrite: string[]; leads: boolean }
type App = { id: string; slug: string; name: string; icon: string; description: string; isPublic: boolean; manifest: Manifest; templateKey: string | null; updatedAt: string; recordCount?: number }
type Template = { key: string; icon: string; name: string; description: string; prompt: string; ready: boolean }
type Job = { id: string; appId: string | null; prompt: string }
type Version = { id: string; prompt: string; createdAt: string }

const hasPublicPage = (m: Manifest) => Object.keys(m.publicRead).length > 0 || m.publicWrite.length > 0 || m.leads

// «Приложения»: свои приложения компании, сборка нового с AI по описанию и витрина готовых шаблонов.
export function AppsView({ onOpenChat }: { onOpenChat: (contactId: string) => void }) {
  const { tr, locale } = useLocale()
  const [apps, setApps] = useState<App[] | null>(null)
  const [templates, setTemplates] = useState<Template[]>([])
  const [canManage, setCanManage] = useState(false)
  const [jobs, setJobs] = useState<Job[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [prompt, setPrompt] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [frameKey, setFrameKey] = useState(0)
  const [lastSummary, setLastSummary] = useState('')
  const promptRef = useRef<HTMLTextAreaElement>(null)

  const load = useCallback(async () => {
    const d = await fetch('/api/apps').then((r) => (r.ok ? r.json() : null)).catch(() => null)
    if (!d) return
    setApps(d.apps)
    setTemplates(d.templates)
    setCanManage(d.canManage)
    setJobs((prev) => [...prev, ...d.jobs.filter((j: Job) => !prev.some((p) => p.id === j.id))])
  }, [])
  useEffect(() => { load() }, [load])

  // Опрос фоновых сборок: когда AI закончил — обновляем список и открываем приложение.
  useEffect(() => {
    if (jobs.length === 0) return
    const t = setInterval(async () => {
      for (const job of jobs) {
        const s = await fetch(`/api/apps/jobs/${job.id}`).then((r) => r.json()).catch(() => null)
        if (!s || s.status === 'pending') continue
        setJobs((prev) => prev.filter((j) => j.id !== job.id))
        if (s.status === 'done') {
          await load()
          setOpenId(s.appId)
          setFrameKey((k) => k + 1)
          setLastSummary(s.summary || tr("Готово"))
          setError('')
        } else setError(tr(s.error) || tr("Не получилось собрать приложение"))
      }
    }, 4000)
    return () => clearInterval(t)
  }, [jobs, load])

  async function generate(appId?: string) {
    const text = prompt.trim()
    if (text.length < 5) { setError(tr("Опишите подробнее, что нужно")); return }
    setBusy(true)
    setError('')
    const res = await fetch(appId ? `/api/apps/${appId}/ai` : '/api/apps', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: text }) }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok && d.jobId) {
      setJobs((prev) => [...prev, { id: d.jobId, appId: appId ?? null, prompt: text }])
      setPrompt('')
      setLastSummary('')
    } else setError(tr(d.message) || tr("Не получилось, попробуйте ещё раз"))
    setBusy(false)
  }

  async function install(key: string) {
    setBusy(true)
    setError('')
    const res = await fetch('/api/apps', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ templateKey: key }) }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok && d.app) {
      await load()
      setOpenId(d.app.id)
    } else setError(tr(d.message) || tr("Не получилось установить"))
    setBusy(false)
  }

  const open = apps?.find((a) => a.id === openId)
  if (open) {
    return (
      <AppScreen
        app={open}
        canManage={canManage}
        building={jobs.some((j) => j.appId === open.id)}
        frameKey={frameKey}
        summary={lastSummary}
        error={error}
        prompt={prompt}
        setPrompt={setPrompt}
        busy={busy}
        onGenerate={() => generate(open.id)}
        onBack={() => { setOpenId(null); setLastSummary(''); setError('') }}
        onChanged={async (reloadFrame) => { await load(); if (reloadFrame) setFrameKey((k) => k + 1) }}
        onDeleted={async () => { setOpenId(null); await load() }}
        onOpenChat={onOpenChat}
      />
    )
  }

  const newJobs = jobs.filter((j) => !j.appId)
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <h2 className="font-display text-2xl font-semibold">{tr("Приложения")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{tr("Свои инструменты под ваш бизнес: запись клиентов, каталог, склад, бонусы. Возьмите готовое или опишите словами — AI соберёт.")}</p>
      </div>

      {apps && apps.length > 0 && (
        <section>
          <p className="mb-2 text-sm font-semibold">{tr("Мои приложения")}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {apps.map((a) => (
              <button key={a.id} onClick={() => { setOpenId(a.id); setFrameKey((k) => k + 1) }} className="flex items-start gap-3 rounded-[22px] border border-border bg-card p-4 text-left transition hover:border-primary/40 hover:shadow-sm">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-muted text-2xl">{a.icon || '🧩'}</span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{tr(a.name)}</span>
                  <span className="line-clamp-2 text-xs text-muted-foreground">{tr(a.description)}</span>
                  {a.isPublic && <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700"><Globe className="size-3" />{tr("есть страница для клиентов")}</span>}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {canManage && (
        <section className="rounded-[28px] border border-primary/20 bg-primary/5 p-5">
          <p className="flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-primary" />{tr("Собрать своё с AI")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{tr("Опишите, как вы работаете и что должно происходить — для сотрудников и для клиентов. AI соберёт приложение за 1–3 минуты, потом его можно менять словами.")}</p>
          <textarea
            ref={promptRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            maxLength={4000}
            placeholder={tr("Например: запись на автомойку. Клиент выбирает тип мойки и класс машины, видит цену и свободное время, оставляет номер. Внутри — очередь на сегодня и отметка «готово».")}
            className="mt-3 w-full rounded-2xl border border-border bg-card p-3 text-sm outline-none focus:border-primary"
          />
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button onClick={() => generate()} disabled={busy || prompt.trim().length < 5} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}{tr("Собрать")}
            </button>
            {newJobs.map((j) => (
              <span key={j.id} className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin text-primary" />{tr("AI собирает: «")}{j.prompt.slice(0, 40)}{j.prompt.length > 40 ? '…' : ''}{tr("» — обычно 1–3 минуты, можно уйти и вернуться")}</span>
            ))}
          </div>
        </section>
      )}

      <section>
        <p className="mb-2 text-sm font-semibold">{tr("Магазин приложений")}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((t) => (
            <div key={t.key} className="flex flex-col rounded-[22px] border border-border bg-card p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-muted text-2xl">{t.icon}</span>
                <div className="min-w-0">
                  <p className="font-semibold">{tr(t.name)}</p>
                  <p className="text-xs text-muted-foreground">{tr(t.description)}</p>
                </div>
              </div>
              {canManage && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {t.ready && (
                    <button onClick={() => install(t.key)} disabled={busy} className="flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-xs font-semibold text-ink-foreground disabled:opacity-50"><Download className="size-3.5" />{tr("Установить")}</button>
                  )}
                  <button
                    onClick={() => { setPrompt(t.prompt); setError(''); promptRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => promptRef.current?.focus(), 300) }}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold"
                  >
                    <Wand2 className="size-3.5" />{t.ready ? tr("Собрать по-своему") : tr("Собрать с AI")}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function AppScreen(props: {
  app: App
  canManage: boolean
  building: boolean
  frameKey: number
  summary: string
  error: string
  prompt: string
  setPrompt: (s: string) => void
  busy: boolean
  onGenerate: () => void
  onBack: () => void
  onChanged: (reloadFrame: boolean) => Promise<void>
  onDeleted: () => Promise<void>
  onOpenChat: (contactId: string) => void
}) {
  const { tr, locale } = useLocale()
  const { app, canManage } = props
  const [versions, setVersions] = useState<Version[] | null>(null)
  const [showVersions, setShowVersions] = useState(false)
  const [copied, setCopied] = useState(false)
  // Приложение на весь экран: на ноутбуке окно в странице показывало только половину приложения.
  const [full, setFull] = useState(false)
  useEscapeClose(() => setFull(false), full)
  const publicUrl = typeof window !== 'undefined' ? `${window.location.origin}/a/${app.slug}` : `/a/${app.slug}`

  async function patch(body: Record<string, unknown>, reloadFrame = false) {
    await fetch(`/api/apps/${app.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    await props.onChanged(reloadFrame)
  }
  async function loadVersions() {
    const d = await fetch(`/api/apps/${app.id}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    setVersions(d?.versions ?? [])
  }
  async function remove() {
    if (!window.confirm(tr("Удалить «{0}» вместе со всеми его данными? Это нельзя отменить.", app.name))) return
    await fetch(`/api/apps/${app.id}`, { method: 'DELETE' }).catch(() => null)
    await props.onDeleted()
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={props.onBack} className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"><ArrowLeft className="size-3.5" />{tr("Все приложения")}</button>
        <span className="text-xl">{app.icon || '🧩'}</span>
        <h2 className="font-display text-lg font-semibold">{tr(app.name)}</h2>
        {canManage && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {hasPublicPage(app.manifest) && (
              <button onClick={() => patch({ isPublic: !app.isPublic }, true)} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${app.isPublic ? 'bg-emerald-600 text-white' : 'border border-border hover:bg-muted'}`}>
                <Globe className="size-3.5" />{app.isPublic ? tr("Страница для клиентов включена") : tr("Включить страницу для клиентов")}
              </button>
            )}
            <button onClick={() => { setShowVersions((v) => !v); if (!versions) loadVersions() }} className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"><History className="size-3.5" />{tr("Версии")}</button>
            <button onClick={remove} className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"><Trash2 className="size-3.5" />{tr("Удалить")}</button>
          </div>
        )}
      </div>

      {app.isPublic && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm">
          <span className="text-emerald-900">{tr("Ссылка для клиентов — отправьте в WhatsApp, поставьте в профиль Instagram:")}</span>
          <code className="truncate rounded bg-white px-2 py-0.5 text-xs">{publicUrl}</code>
          <button onClick={() => { navigator.clipboard?.writeText(publicUrl); setCopied(true); setTimeout(() => setCopied(false), 1500) }} className="flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white">
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? tr("Скопировано") : tr("Копировать")}
          </button>
          <a href={publicUrl} target="_blank" rel="noopener" className="flex items-center gap-1 text-xs font-semibold text-emerald-800 underline"><ExternalLink className="size-3.5" />{tr("Открыть")}</a>
        </div>
      )}

      {showVersions && versions && (
        <div className="rounded-2xl border border-border bg-card p-4 text-sm">
          <p className="font-semibold">{tr("Прошлые версии")}</p>
          {versions.length === 0 && <p className="mt-1 text-xs text-muted-foreground">{tr("Пока одна версия. Каждое изменение через AI сохраняет предыдущую — сюда.")}</p>}
          <ul className="mt-2 divide-y divide-border">
            {versions.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0"><span className="text-xs text-muted-foreground">{new Date(v.createdAt).toLocaleString(INTL_LOCALE[locale])}</span><span className="block truncate text-xs">{tr("до изменения:")}{" "}{v.prompt || '—'}</span></span>
                <button onClick={async () => { await patch({ restoreVersionId: v.id }, true); loadVersions() }} className="shrink-0 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold">{tr("Вернуть")}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {canManage && (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={props.prompt}
              onChange={(e) => props.setPrompt(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !props.busy && !props.building) props.onGenerate() }}
              maxLength={4000}
              placeholder={tr("Что поменять? Например: добавь выбор филиала, сделай акцентный цвет синим")}
              className="h-10 flex-1 rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-primary"
            />
            <button onClick={props.onGenerate} disabled={props.busy || props.building || props.prompt.trim().length < 5} className="flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {props.busy || props.building ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}{tr("Изменить с AI")}
            </button>
          </div>
          {props.building && <p className="mt-2 text-xs text-muted-foreground">{tr("AI меняет приложение — обычно 1–3 минуты. Данные приложения не теряются.")}</p>}
          {!props.building && props.summary && <p className="mt-2 text-xs text-emerald-800">✓ {props.summary}</p>}
          {props.error && <p className="mt-2 text-xs text-red-600">{props.error}</p>}
        </div>
      )}

      <div className="-mb-2 flex justify-end">
        <button onClick={() => setFull(true)} className="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
          <Maximize2 className="size-3.5" />{tr("На весь экран")}
        </button>
      </div>
      <div className={full ? 'fixed inset-0 z-[60] bg-white' : 'h-[calc(100dvh-7rem)] min-h-[560px] overflow-hidden rounded-[22px] border border-border bg-white'}>
        {full && (
          <button onClick={() => setFull(false)} title={tr("Свернуть")} aria-label={tr("Свернуть")}
            className="fixed bottom-4 right-4 z-[61] grid size-10 place-items-center rounded-full border border-border bg-card/90 shadow-lg backdrop-blur hover:bg-card">
            <Minimize2 className="size-4" />
          </button>
        )}
        <MiniAppFrame key={`${app.id}-${props.frameKey}`} src={`/x/${app.id}`} rpcUrl={`/api/apps/${app.id}/rpc`} mode="internal" onOpenChat={props.onOpenChat} />
      </div>
    </div>
  )
}
