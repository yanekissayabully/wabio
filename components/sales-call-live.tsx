'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, Check, Copy, Headphones, Loader2, Mic, MonitorUp, Sparkles, Square, Wand2 } from 'lucide-react'
import type { CompanyOption } from '@/app/admin/calls/companies'
import type { CallBrief } from '@/lib/sales-call'

type Chunk = { id: string; offsetMs: number; speaker: string; text: string }
type Initial = { id: string; title: string; status: string; companyId: string | null; costUsd: number; analyzedLen: number; appliedAt: string | null; brief: CallBrief | null; chunks: Chunk[] }
type Speaker = 'client' | 'team'
type Source = { speaker: Speaker; stream: MediaStream; analyser: AnalyserNode; buf: Float32Array<ArrayBuffer>; peak: number; level: number }

// Кусок записи ~20 с: достаточно, чтобы фраза не рвалась посередине слишком часто, и текст появлялся почти сразу.
const SEG_MS = 20_000
// Ниже этой громкости кусок считаем тишиной и не отправляем — не платим за распознавание пустоты.
const SILENCE_RMS = 0.006
// Живой разбор: не чаще раза в 90 секунд и только если разговор заметно вырос.
const ANALYZE_EVERY_MS = 90_000
const ANALYZE_MIN_GROWTH = 400
const MIME = typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'

const LABEL: Record<string, string> = { client: 'Клиент', team: 'Wabio', note: 'Заметка' }
const COLOR: Record<string, string> = { client: 'text-primary', team: 'text-foreground', note: 'text-amber-700' }
const clock = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`
const textLen = (chunks: Chunk[]) => chunks.reduce((n, c) => n + c.text.length, 0)

export function SalesCallLive({ initial, companies, teamAi }: { initial: Initial; companies: CompanyOption[]; teamAi: boolean }) {
  const callId = initial.id
  const [title, setTitle] = useState(initial.title)
  const [status, setStatus] = useState(initial.status)
  const [companyId, setCompanyId] = useState(initial.companyId ?? '')
  const [chunks, setChunks] = useState<Chunk[]>(initial.chunks)
  const [brief, setBrief] = useState<CallBrief | null>(initial.brief)
  const [cost, setCost] = useState(initial.costUsd)
  const [recording, setRecording] = useState(false)
  const [levels, setLevels] = useState<Record<Speaker, number>>({ client: 0, team: 0 })
  const [pending, setPending] = useState(0)
  const [analyzing, setAnalyzing] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  const sources = useRef<Source[]>([])
  const streams = useRef<MediaStream[]>([])
  const ctx = useRef<AudioContext | null>(null)
  const running = useRef(false)
  const sessionStart = useRef(0)
  const baseOffset = useRef(initial.chunks.length ? initial.chunks[initial.chunks.length - 1].offsetMs + SEG_MS : 0)
  const pendingRef = useRef(0)
  const lastAnalyze = useRef(0)
  const analyzedChars = useRef(initial.brief ? textLen(initial.chunks) : 0)
  const analyzingRef = useRef(false)
  const chunksRef = useRef(chunks)
  chunksRef.current = chunks
  const endRef = useRef<HTMLDivElement>(null)

  const nowOffset = () => (sessionStart.current ? Date.now() - sessionStart.current : 0) + baseOffset.current

  const addChunk = (c: Chunk) => setChunks((prev) => [...prev, c].sort((a, b) => a.offsetMs - b.offsetMs))

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }) }, [chunks.length])

  const patch = useCallback(async (data: Record<string, unknown>) => {
    await fetch(`/api/admin/sales-calls/${callId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null)
  }, [callId])

  async function upload(blob: Blob, speaker: Speaker, offsetMs: number, seconds: number) {
    pendingRef.current += 1
    setPending(pendingRef.current)
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const form = new FormData()
        form.append('file', blob, 'chunk.webm')
        form.append('speaker', speaker)
        form.append('offsetMs', String(offsetMs))
        form.append('seconds', String(Math.round(seconds)))
        const res = await fetch(`/api/admin/sales-calls/${callId}/audio`, { method: 'POST', body: form }).catch(() => null)
        const j = res ? await res.json().catch(() => ({})) : {}
        if (res?.ok) {
          if (j.chunk) addChunk(j.chunk)
          return
        }
        if (res && res.status < 500 && res.status !== 409) { setError(j.message || 'Не получилось расшифровать кусок записи'); return }
        if (res?.status === 409 || res?.status === 503) { setError(j.message || 'Распознавание недоступно'); return }
      }
      setError('Кусок записи не расшифровался — проверьте интернет. Запись продолжается.')
    } finally {
      pendingRef.current -= 1
      setPending(pendingRef.current)
    }
  }

  // Каждый источник пишется кусками: MediaRecorder перезапускается каждые 20 с, чтобы каждый кусок был
  // самостоятельным файлом, который можно сразу отдать на распознавание.
  function recordSegment(src: Source) {
    if (!running.current) return
    const rec = new MediaRecorder(src.stream, { mimeType: MIME, audioBitsPerSecond: 32_000 })
    const parts: Blob[] = []
    const startedAt = Date.now()
    const offsetMs = nowOffset()
    src.peak = 0
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
    rec.onstop = () => {
      const seconds = (Date.now() - startedAt) / 1000
      const blob = new Blob(parts, { type: MIME })
      if (src.peak >= SILENCE_RMS && blob.size > 1500 && seconds >= 1) void upload(blob, src.speaker, offsetMs, seconds)
      recordSegment(src)
    }
    rec.start()
    setTimeout(() => { if (rec.state === 'recording') rec.stop() }, SEG_MS)
  }

  async function start() {
    setError('')
    if (!navigator.mediaDevices?.getDisplayMedia) { setError('Этот браузер не умеет записывать звук вкладки. Нужен Chrome или Edge на компьютере.'); return }
    let tab: MediaStream | null = null
    let mic: MediaStream | null = null
    try {
      // Chrome просит выбрать, что показать: выберите вкладку Google Meet и включите «Поделиться звуком вкладки».
      tab = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, selfBrowserSurface: 'exclude', systemAudio: 'exclude' } as DisplayMediaStreamOptions)
    } catch {
      setError('Запись вкладки отменена.')
      return
    }
    if (!tab.getAudioTracks().length) {
      tab.getTracks().forEach((t) => t.stop())
      setError('Звук вкладки не выбран. Нажмите «Начать запись» ещё раз, выберите вкладку Google Meet и включите переключатель «Поделиться звуком вкладки».')
      return
    }
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch {
      setError('Нет доступа к микрофону — пишем только голос клиента. Разрешите микрофон для wabio.kz, чтобы в расшифровке были и ваши реплики.')
    }

    const ac = new AudioContext()
    ctx.current = ac
    const make = (speaker: Speaker, stream: MediaStream): Source => {
      const analyser = ac.createAnalyser()
      analyser.fftSize = 1024
      ac.createMediaStreamSource(stream).connect(analyser)
      return { speaker, stream, analyser, buf: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)), peak: 0, level: 0 }
    }
    const tabAudio = new MediaStream(tab.getAudioTracks())
    sources.current = [make('client', tabAudio), ...(mic ? [make('team', mic)] : [])]
    // Если в Chrome нажали «Закрыть доступ» — запись заканчивается, как по кнопке «Стоп».
    tab.getAudioTracks()[0].addEventListener('ended', () => stop())
    streams.current = [tab, ...(mic ? [mic] : [])]

    if (status !== 'live') { setStatus('live'); await patch({ status: 'live' }) }
    baseOffset.current = chunksRef.current.length ? Math.max(baseOffset.current, chunksRef.current[chunksRef.current.length - 1].offsetMs + SEG_MS) : baseOffset.current
    sessionStart.current = Date.now()
    running.current = true
    setRecording(true)
    lastAnalyze.current = Date.now()
    sources.current.forEach(recordSegment)
  }

  function stop() {
    if (!running.current) return
    running.current = false
    setRecording(false)
    baseOffset.current = nowOffset()
    sessionStart.current = 0
    // Последние куски дописываются в onstop и уходят на распознавание; потоки гасим чуть позже.
    const all = streams.current
    setTimeout(() => {
      all.forEach((s) => s.getTracks().forEach((t) => t.stop()))
      ctx.current?.close().catch(() => {})
      ctx.current = null
    }, 300)
  }

  // Индикаторы громкости и пиковый уровень куска (по нему отсекаем тишину).
  useEffect(() => {
    if (!recording) return
    const t = setInterval(() => {
      const next: Record<Speaker, number> = { client: 0, team: 0 }
      for (const s of sources.current) {
        s.analyser.getFloatTimeDomainData(s.buf)
        let sum = 0
        for (let i = 0; i < s.buf.length; i++) sum += s.buf[i] * s.buf[i]
        const rms = Math.sqrt(sum / s.buf.length)
        s.peak = Math.max(s.peak, rms)
        next[s.speaker] = rms
      }
      setLevels(next)
      setElapsed(nowOffset())
    }, 200)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording])

  const analyze = useCallback(async (mode: 'live' | 'final') => {
    if (analyzingRef.current) return
    analyzingRef.current = true
    setAnalyzing(true)
    lastAnalyze.current = Date.now()
    const chars = textLen(chunksRef.current)
    try {
      const res = await fetch(`/api/admin/sales-calls/${callId}/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }) }).catch(() => null)
      const j = res ? await res.json().catch(() => ({})) : {}
      if (res?.ok) {
        setBrief(j.brief)
        setCost(j.costUsd ?? 0)
        analyzedChars.current = chars
        setError('')
      } else setError(j.message || 'Разбор не получился, попробуйте ещё раз')
    } finally {
      analyzingRef.current = false
      setAnalyzing(false)
    }
  }, [callId])

  // Живой разбор во время записи.
  useEffect(() => {
    if (!recording) return
    const t = setInterval(() => {
      const grown = textLen(chunksRef.current) - analyzedChars.current
      if (!analyzingRef.current && grown >= ANALYZE_MIN_GROWTH && Date.now() - lastAnalyze.current >= ANALYZE_EVERY_MS) void analyze('live')
    }, 15_000)
    return () => clearInterval(t)
  }, [recording, analyze])

  async function finish() {
    stop()
    // Ждём, пока последние куски расшифруются (до минуты), затем итоговый разбор.
    const until = Date.now() + 60_000
    await new Promise((r) => setTimeout(r, 800))
    while (pendingRef.current > 0 && Date.now() < until) await new Promise((r) => setTimeout(r, 500))
    if (textLen(chunksRef.current) > 0) await analyze('final')
    if (status === 'live') { setStatus('done'); await patch({ status: 'done' }) }
  }

  async function addNote() {
    const text = note.trim()
    if (!text) return
    const res = await fetch(`/api/admin/sales-calls/${callId}/note`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, offsetMs: nowOffset() }) }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    if (res?.ok && j.chunk) { addChunk(j.chunk); setNote('') } else setError('Заметка не сохранилась')
  }

  useEffect(() => () => { if (running.current) stop() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const newChars = textLen(chunks) - analyzedChars.current
  const canAnalyze = teamAi && !analyzing && textLen(chunks) >= 80

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-[1440px]">
        <a href="/admin/calls" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Все созвоны</a>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => patch({ title })} placeholder="Название созвона" className="h-11 min-w-0 flex-1 rounded-xl border border-transparent bg-transparent font-display text-2xl font-semibold outline-none hover:border-border focus:border-primary" />
          <span className="text-xs text-muted-foreground">AI на ключе команды: ${cost.toFixed(2)}</span>
        </div>

        {!teamAi && (
          <p className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /><span>Не подключён ключ OpenAI команды Wabio — запись не расшифруется. Вставьте его на странице <a href="/admin/calls" className="font-semibold underline">«Созвоны с AI»</a> и обновите эту страницу. Можно пока вести созвон заметками.</span>
          </p>
        )}
        {error && <p className="mt-3 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          {/* Левая колонка: запись и расшифровка */}
          <div className="flex min-h-[70vh] flex-col rounded-[28px] border border-border bg-card p-5">
            <div className="flex flex-wrap items-center gap-2">
              {!recording ? (
                <button onClick={start} disabled={!teamAi} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                  <MonitorUp className="size-4" />{chunks.length ? 'Продолжить запись' : 'Начать запись'}
                </button>
              ) : (
                <button onClick={stop} className="flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold"><Square className="size-4" />Пауза</button>
              )}
              <button onClick={finish} disabled={analyzing || (!recording && status !== 'live')} className="flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-semibold text-ink-foreground disabled:opacity-40">
                <Check className="size-4" />Завершить созвон
              </button>
              {recording && (
                <span className="ml-auto flex items-center gap-3 text-xs font-semibold">
                  <span className="flex items-center gap-1.5 text-red-600"><span className="size-2 animate-pulse rounded-full bg-red-600" />{clock(elapsed)}</span>
                  <Meter label="Клиент" value={levels.client} />
                  <Meter label="Вы" value={levels.team} />
                </span>
              )}
            </div>
            {!recording && chunks.length === 0 && (
              <div className="mt-4 space-y-2 rounded-2xl bg-muted/60 p-4 text-sm text-muted-foreground">
                <p className="font-semibold text-foreground">Как записать созвон</p>
                <p>1. Откройте звонок в Google Meet в этом же Chrome.</p>
                <p>2. Нажмите «Начать запись» → вкладка «Вкладка Chrome» → выберите Meet → включите «Поделиться звуком вкладки» → «Поделиться». Микрофон Chrome спросит отдельно.</p>
                <p className="flex items-start gap-1.5"><Headphones className="mt-0.5 size-4 shrink-0" />Наденьте наушники: иначе микрофон услышит клиента из колонок и его слова попадут в расшифровку дважды.</p>
                <p>Скажите клиенту в начале, что звонок записывается для конспекта.</p>
              </div>
            )}

            <div className="mt-4 flex-1 space-y-2 overflow-y-auto pr-1 text-sm" style={{ maxHeight: '60vh' }}>
              {chunks.map((c) => (
                <p key={c.id} className="leading-relaxed">
                  <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">{clock(c.offsetMs)}</span>
                  <span className={`font-semibold ${COLOR[c.speaker] ?? ''}`}>{LABEL[c.speaker] ?? c.speaker}:</span> {c.text}
                </p>
              ))}
              {pending > 0 && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />Расшифровываю…</p>}
              <div ref={endRef} />
            </div>

            <div className="mt-3 flex gap-2 border-t border-border pt-3">
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Заметка в разговор: что клиент написал в чат Meet, цифры, договорённости. Можно вставить и весь созвон текстом." className="min-w-0 flex-1 resize-y rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
              <button onClick={addNote} disabled={!note.trim()} className="h-10 self-end rounded-xl border border-border px-3 text-sm font-semibold disabled:opacity-40">Добавить</button>
            </div>
          </div>

          {/* Правая колонка: что собрал AI */}
          <div className="rounded-[28px] border border-border bg-card p-5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex items-center gap-2 font-display text-lg font-semibold"><Sparkles className="size-5 text-primary" />Что понял AI</p>
              <button onClick={() => analyze(status === 'live' && recording ? 'live' : 'final')} disabled={!canAnalyze} className="ml-auto flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-semibold disabled:opacity-40">
                {analyzing ? <Loader2 className="size-3.5 animate-spin" /> : <Wand2 className="size-3.5" />}{analyzing ? 'Разбираю…' : brief ? 'Обновить разбор' : 'Разобрать'}
              </button>
            </div>
            {recording && <p className="mt-1 text-xs text-muted-foreground">Обновляется сам примерно раз в 1,5 минуты, пока идёт разговор{newChars > 0 ? ` · новых символов: ${newChars}` : ''}.</p>}
            {!brief && <p className="mt-6 text-sm text-muted-foreground">Здесь появятся боли клиента, ТЗ, подсказки, что спросить, и готовая CRM — после первой минуты-двух разговора.</p>}
            {brief && <BriefView brief={brief} />}
            {brief && (
              <ApplyBlock
                callId={callId}
                companies={companies}
                companyId={companyId}
                onCompany={(id) => { setCompanyId(id); void patch({ companyId: id || null }) }}
                applied={status === 'applied'}
                onApplied={() => setStatus('applied')}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Meter({ label, value }: { label: string; value: number }) {
  const pct = Math.min(100, Math.round(Math.sqrt(value) * 220))
  return (
    <span className="flex items-center gap-1 text-muted-foreground">
      {label === 'Вы' ? <Mic className="size-3.5" /> : <MonitorUp className="size-3.5" />}{label}
      <span className="h-1.5 w-12 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-emerald-500 transition-[width]" style={{ width: `${pct}%` }} /></span>
    </span>
  )
}

function Section({ title, items, tone }: { title: string; items: string[]; tone?: 'accent' }) {
  if (!items?.length) return null
  return (
    <div className={`mt-4 ${tone === 'accent' ? 'rounded-2xl border border-primary/30 bg-primary/5 p-3' : ''}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <ul className="mt-1.5 space-y-1 text-sm">{items.map((x, i) => <li key={i}>— {x}</li>)}</ul>
    </div>
  )
}

function BriefView({ brief }: { brief: CallBrief }) {
  const [copied, setCopied] = useState(false)
  const c = brief.company
  const facts = [c.name, c.niche, c.city, c.teamSize && `команда: ${c.teamSize}`, c.channels.length ? `каналы: ${c.channels.join(', ')}` : ''].filter(Boolean)
  const plan = brief.plan
  async function copyTz() {
    await navigator.clipboard.writeText(`${brief.tz}\n\nБоли клиента:\n${brief.pains.map((p) => `— ${p}`).join('\n')}`).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div>
      {facts.length > 0 && <p className="mt-4 text-sm font-semibold">{facts.join(' · ')}</p>}
      <Section title="Спросите сейчас" items={brief.askNext} tone="accent" />
      <Section title="Боли" items={brief.pains} />
      {brief.currentProcess && (
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Как продают сейчас</p>
          <p className="mt-1.5 text-sm">{brief.currentProcess}</p>
        </div>
      )}
      <Section title="Что хотят от CRM" items={brief.requirements} />
      <Section title="Сомнения" items={brief.objections} />
      <Section title="Договорённости" items={brief.nextSteps} />

      <div className="mt-5 rounded-2xl border border-border p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">CRM под клиента</p>
        <p className="mt-1 text-sm font-semibold">Воронка «{plan.pipelineName}»</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {plan.stages.map((s, i) => (
            <span key={i} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.kind === 'won' ? 'bg-emerald-100 text-emerald-800' : s.kind === 'lost' ? 'bg-red-50 text-red-600' : 'bg-muted'}`}>{s.name}</span>
          ))}
        </div>
        {plan.dealFields.length > 0 && <p className="mt-3 text-sm"><span className="text-muted-foreground">Поля сделки:</span> {plan.dealFields.map((f) => f.type === 'SELECT' && f.options.length ? `${f.name} (${f.options.join(' / ')})` : f.name).join(', ')}</p>}
        {plan.tags.length > 0 && <p className="mt-1.5 text-sm"><span className="text-muted-foreground">Теги:</span> {plan.tags.map((t) => t.name).join(', ')}</p>}
        {plan.quickReplies.length > 0 && (
          <details className="mt-1.5 text-sm">
            <summary className="cursor-pointer"><span className="text-muted-foreground">Быстрые ответы:</span> {plan.quickReplies.length}</summary>
            <ul className="mt-1 space-y-1.5">{plan.quickReplies.map((q, i) => <li key={i}><span className="font-semibold">{q.title}:</span> {q.body}</li>)}</ul>
          </details>
        )}
        {brief.knowledge && (
          <details className="mt-1.5 text-sm">
            <summary className="cursor-pointer text-muted-foreground">Знания для AI-продавца</summary>
            <p className="mt-1 whitespace-pre-wrap">{brief.knowledge}</p>
          </details>
        )}
      </div>

      {brief.tz && (
        <details className="mt-4 rounded-2xl border border-border p-4" open>
          <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            ТЗ на внедрение
            <button onClick={(e) => { e.preventDefault(); void copyTz() }} className="ml-auto flex items-center gap-1 rounded-lg border border-border px-2 py-1 normal-case tracking-normal text-foreground">
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? 'Скопировано' : 'Копировать'}
            </button>
          </summary>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{brief.tz}</p>
        </details>
      )}
    </div>
  )
}

type Report = { stagesMode: string; pipelineName: string; stages: number; dealFields: number; tags: number; quickReplies: number; knowledge: boolean }

function ApplyBlock({ callId, companies, companyId, onCompany, applied, onApplied }: { callId: string; companies: CompanyOption[]; companyId: string; onCompany: (id: string) => void; applied: boolean; onApplied: () => void }) {
  const [parts, setParts] = useState({ stages: true, dealFields: true, tags: true, quickReplies: true, knowledge: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState<Report | null>(null)
  const company = companies.find((c) => c.id === companyId)

  async function apply() {
    if (!company) return
    if (!window.confirm(`Применить CRM к компании «${company.label}»?\n\nЭтапы основной воронки заменятся, если в ней ещё нет сделок; иначе рядом появится новая воронка. Поля, теги и быстрые ответы добавятся, существующие не трогаем.`)) return
    setBusy(true)
    setError('')
    const res = await fetch(`/api/admin/sales-calls/${callId}/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ parts }) }).catch(() => null)
    const j = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    if (res?.ok) { setReport(j.report); onApplied() } else setError(j.message || 'Не получилось применить')
  }

  const box = (key: keyof typeof parts, label: string) => (
    <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={parts[key]} onChange={(e) => setParts({ ...parts, [key]: e.target.checked })} className="size-4" />{label}</label>
  )

  return (
    <div className="mt-5 rounded-2xl border-2 border-primary/30 p-4">
      <p className="font-semibold">Применить к компании клиента</p>
      <select value={companyId} onChange={(e) => onCompany(e.target.value)} className="mt-2 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm">
        <option value="">Выберите компанию…</option>
        {companies.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {box('stages', 'Воронка')}{box('dealFields', 'Поля сделки')}{box('tags', 'Теги')}{box('quickReplies', 'Быстрые ответы')}{box('knowledge', 'Знания AI-продавца')}
      </div>
      <button onClick={apply} disabled={!company || busy} className="mt-3 flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}{applied ? 'Применить ещё раз' : 'Применить CRM'}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {report && (
        <p className="mt-2 text-sm text-emerald-800">
          Готово: {report.stagesMode === 'replaced' ? `этапы воронки «${report.pipelineName}» заменены (${report.stages})` : report.stagesMode === 'created' ? `создана воронка «${report.pipelineName}» (${report.stages} этапов)` : 'воронку не трогали'}
          {` · полей: ${report.dealFields} · тегов: ${report.tags} · быстрых ответов: ${report.quickReplies}`}{report.knowledge ? ' · знания AI-продавца дописаны' : ''}.
        </p>
      )}
      {!company && <p className="mt-2 text-xs text-muted-foreground">Клиента ещё нет в списке — пусть зарегистрируется на wabio.kz, затем обновите страницу.</p>}
    </div>
  )
}
