'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Search, LayoutGrid, Rows3, Info, CheckSquare, Square, Clock, AlertCircle, Settings2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { money } from '@/lib/deal-constants'
import { DealEditor } from '@/components/deal-editor'
import { CreateDealModal } from '@/components/create-deal-modal'
import { PipelineSettings } from '@/components/pipeline-settings'
import { TagT } from '@/components/tag-picker'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'
import { LIVE_UPDATE_EVENT, markSelfAction } from '@/lib/notify-bus'
import { useEscapeClose } from '@/components/escape-close'
import { phoneLabel, phoneMatches } from '@/lib/phone'
import { visibleInPipeline } from '@/lib/custom-fields'

type Stage = { id: string; name: string; order: number; isWon: boolean; isLost: boolean; description: string | null; pipelineId: string; requiredFields: string[] }
type Pipeline = { id: string; name: string; isDefault: boolean }

const PIPELINE_KEY = 'wabio.deals.pipeline'
const COL_STEP = 40 // карточек в колонке за раз
const LIST_STEP = 150 // строк в списке за раз
const REQUIREMENTS: [string, string][] = [['budget', 'Сумма сделки'], ['paidInFull', 'Оплачено полностью (подтверждённые оплаты не меньше суммы сделки)'], ['assignee', 'Ответственный'], ['contactName', 'Имя клиента']]
type Deal = {
  id: string
  title: string
  code: string
  stageId: string
  budget: number | null
  updatedAt: string
  contact: { id: string; name: string | null; waId: string }
  assignee: { id: string; name: string | null; email: string } | null
  tags: TagT[]
  _count: { tasks: number }
  paid?: number | null // подтверждённые оплаты минус возвраты; null — оплат не было
}

// Долг по сделке: показываем, когда клиент уже платил, но не всю сумму, или сделка закрыта успешно без полной оплаты.
function dealDebt(deal: Deal, stage: Stage | undefined): number {
  if (!deal.budget || deal.budget <= 0 || stage?.isLost) return 0
  const paid = deal.paid ?? 0
  if (paid <= 0 && !stage?.isWon) return 0
  return Math.max(0, deal.budget - paid)
}

// Сделка "зависла" — давно ни одного изменения (сообщение от клиента тоже
// считается, статус чата меняется тем же updatedAt) и это не закрытый этап.
// Порог фиксированный, не настройка — сознательно, чтобы не плодить лишний
// экран ради одного числа; можно вынести в настройку компании позже, если
// понадобится другое значение под разные бизнесы.
const STALE_DAYS = 3
function isStaleDeal(deal: Deal, stage: Stage | undefined): boolean {
  if (!stage || stage.isWon || stage.isLost) return false
  return Date.now() - new Date(deal.updatedAt).getTime() > STALE_DAYS * 24 * 60 * 60 * 1000
}
function hasNoOpenTask(deal: Deal, stage: Stage | undefined): boolean {
  if (!stage || stage.isWon || stage.isLost) return false
  return deal._count.tasks === 0
}
type Member = { id: string; name: string | null; email: string }
type DealField = { id: string; name: string; pipelineIds?: string[] }

const SORTS = {
  recent: (a: Deal, b: Deal) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  oldest: (a: Deal, b: Deal) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
  budgetDesc: (a: Deal, b: Deal) => (b.budget ?? -1) - (a.budget ?? -1),
  budgetAsc: (a: Deal, b: Deal) => (a.budget ?? Infinity) - (b.budget ?? Infinity),
} as const

export function DealsBoard({ currentUserId, isAdmin }: { currentUserId: string; isAdmin?: boolean }) {
  const { t, locale, tr } = useLocale()
  const [stages, setStages] = useState<Stage[]>([])
  const [pipelines, setPipelines] = useState<Pipeline[]>([])
  const [pipelineId, setPipelineIdState] = useState('')
  const [pipelineSettingsFor, setPipelineSettingsFor] = useState<string | null>(null)
  const [deals, setDeals] = useState<Deal[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [allTags, setAllTags] = useState<TagT[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [creatingOpen, setCreatingOpen] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dragOverStage, setDragOverStage] = useState<string | null>(null)
  const [dragStageId, setDragStageId] = useState<string | null>(null)
  const [addingAfter, setAddingAfter] = useState<string | 'end' | null>(null)
  const [newStageName, setNewStageName] = useState('')
  const [search, setSearch] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('')
  const [stageFilter, setStageFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [sortBy, setSortBy] = useState<keyof typeof SORTS>('recent')
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban')
  const [hintOpenFor, setHintOpenFor] = useState<string | null>(null)
  // Панель подсказки этапа закрывается кликом мимо и Esc. Сначала снимаем фокус — textarea сохранит текст по onBlur.
  useEscapeClose(() => { (document.activeElement as HTMLElement | null)?.blur(); setHintOpenFor(null) }, !!hintOpenFor)
  useEffect(() => {
    if (!hintOpenFor) return
    const onDown = (e: MouseEvent) => {
      const el = e.target as Element | null
      if (el?.closest('[data-stage-hint]') || el?.closest('[data-stage-hint-toggle]')) return
      ;(document.activeElement as HTMLElement | null)?.blur()
      setHintOpenFor(null)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [hintOpenFor])
  const [renamingId, setRenamingId] = useState<string | null>(null)
  // Сколько карточек рисовать: по колонке и в списке. При тысяче с лишним сделок доска рисовала всё сразу и тормозила.
  const [colLimit, setColLimit] = useState<Record<string, number>>({})
  const [listLimit, setListLimit] = useState(LIST_STEP)
  const lastLoadRef = useRef(0)
  // Перенос пальцем: на телефоне стандартное перетаскивание браузера почти не работает — держим карточку ~0,35 с,
  // ведём над нужной колонкой и отпускаем. Состояние в ref, чтобы не перерисовывать доску на каждое движение пальца.
  const touchRef = useRef<{ id: string; fromStage: string; x: number; y: number; timer: number; active: boolean; ghost: HTMLDivElement | null; over: string | null; move: (e: TouchEvent) => void } | null>(null)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const suppressClickRef = useRef(false)

  // Массовые действия — режим множественного выбора карточек/строк. Пока он
  // включён, клик по сделке выбирает её вместо открытия карточки, а
  // перетаскивание отключено (иначе конфликтовало бы с выбором).
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [dealFields, setDealFields] = useState<DealField[]>([])
  const [bulkTagId, setBulkTagId] = useState('')
  const [bulkFieldId, setBulkFieldId] = useState('')
  const [bulkFieldValue, setBulkFieldValue] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)

  async function load() {
    lastLoadRef.current = Date.now()
    const [dealsRes, stagesRes, teamRes, tagsRes, fieldsRes] = await Promise.all([fetch('/api/deals'), fetch('/api/stages', { cache: 'no-store' }), fetch('/api/team'), fetch('/api/tags'), fetch('/api/deal-fields')])
    if (dealsRes.ok) setDeals((await dealsRes.json()).deals)
    if (stagesRes.ok) {
      const d = await stagesRes.json()
      setStages(d.stages)
      setPipelines(d.pipelines ?? [])
      // Выбранная воронка запоминается в браузере; если её удалили — основная.
      const list: Pipeline[] = d.pipelines ?? []
      setPipelineIdState((cur) => {
        let saved = cur
        if (!saved) try { saved = localStorage.getItem(PIPELINE_KEY) ?? '' } catch {}
        return list.some((p) => p.id === saved) ? saved : list.find((p) => p.isDefault)?.id ?? list[0]?.id ?? ''
      })
    }
    if (teamRes.ok) setMembers((await teamRes.json()).users)
    if (tagsRes.ok) setAllTags((await tagsRes.json()).tags)
    if (fieldsRes.ok) setDealFields((await fieldsRes.json()).fields)
  }

  useEffect(() => { load() }, [])

  // Живое обновление доски: NotificationCenter шлёт это событие, когда
  // поллинг находит что-то новое (сделка передвинута, тег добавлен и т.д.) —
  // не перезапускаем только пока идёт перетаскивание карточки: замена всего
  // списка deals прямо посреди drag'а сорвала бы взаимодействие.
  useEffect(() => {
    // Живое обновление доски — не чаще раза в 30 с: полная перезагрузка сделок на каждое событие тормозила работу.
    function onLiveUpdate() { if (!dragId && Date.now() - lastLoadRef.current > 30_000) load() }
    window.addEventListener(LIVE_UPDATE_EVENT, onLiveUpdate)
    return () => window.removeEventListener(LIVE_UPDATE_EVENT, onLiveUpdate)
  }, [dragId])

  function setPipelineId(id: string) {
    setPipelineIdState(id)
    setStageFilter('')
    try { localStorage.setItem(PIPELINE_KEY, id) } catch {}
  }

  // Новая воронка — поле прямо в ряду воронок (раньше был window.prompt, который блокирует вкладку).
  const [newPipeline, setNewPipeline] = useState<string | null>(null)
  const [newPipelineError, setNewPipelineError] = useState('')
  const [creatingPipeline, setCreatingPipeline] = useState(false)
  async function addPipeline() {
    const name = (newPipeline ?? '').trim()
    if (!name || creatingPipeline) return
    setCreatingPipeline(true)
    const res = await fetch('/api/pipelines', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }).catch(() => null)
    const json = res ? await res.json().catch(() => ({})) : {}
    setCreatingPipeline(false)
    if (!res?.ok) { setNewPipelineError(tr(json.message) || t('deals.removeFailed')); return }
    setNewPipeline(null)
    setNewPipelineError('')
    setPipelineId(json.pipeline.id)
    load()
  }

  async function updateStageRequirements(id: string, requiredFields: string[]) {
    setStages((prev) => prev.map((s) => (s.id === id ? { ...s, requiredFields } : s)))
    await fetch(`/api/stages/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requiredFields }) })
  }

  // Этапы выбранной воронки (если воронка одна — все этапы).
  const pipelineStageIds = useMemo(() => new Set(stages.filter((s) => !pipelineId || s.pipelineId === pipelineId).map((s) => s.id)), [stages, pipelineId])

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = deals.filter((d) => pipelineStageIds.has(d.stageId))
    if (assigneeFilter) list = list.filter((d) => (assigneeFilter === 'none' ? !d.assignee : d.assignee?.id === assigneeFilter))
    if (stageFilter) list = list.filter((d) => d.stageId === stageFilter)
    if (tagFilter) list = list.filter((d) => d.tags.some((t) => t.id === tagFilter))
    if (q) list = list.filter((d) => d.title.toLowerCase().includes(q) || (d.contact.name ?? '').toLowerCase().includes(q) || phoneMatches(d.contact.waId, q))
    return [...list].sort(SORTS[sortBy])
  }, [deals, search, assigneeFilter, stageFilter, tagFilter, sortBy, pipelineStageIds])

  // Сменился фильтр, поиск или воронка — выбранные, но теперь скрытые сделки снимаем с выбора: массовое действие
  // (в том числе удаление) должно касаться только того, что видно на экране.
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev
      const visible = new Set(filteredDeals.map((d) => d.id))
      const next = new Set([...prev].filter((id) => visible.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [filteredDeals])

  // Нативный HTML5 drag делает скриншот элемента для "призрака" под курсором.
  // Наши цвета завязаны на CSS-переменные (oklch) — некоторые браузеры не
  // успевают их разрешить в момент снимка и рисуют пустой белый прямоугольник.
  // Подсовываем свой лёгкий клон с обычными инлайн-цветами вместо этого.
  // Колонка под пальцем: сначала точное попадание, иначе — по горизонтали (палец ниже последней карточки короткой колонки).
  function stageUnder(x: number, y: number) {
    const el = document.elementFromPoint(x, y) as HTMLElement | null
    const hit = el?.closest<HTMLElement>('[data-stage-col]')?.dataset.stageCol
    if (hit) return hit
    for (const col of boardRef.current?.querySelectorAll<HTMLElement>('[data-stage-col]') ?? []) {
      const r = col.getBoundingClientRect()
      if (x >= r.left && x <= r.right && y >= r.top) return col.dataset.stageCol ?? null
    }
    return null
  }

  function endTouchDrag(commit: boolean) {
    const t = touchRef.current
    if (!t) return
    window.clearTimeout(t.timer)
    document.removeEventListener('touchmove', t.move)
    t.ghost?.remove()
    touchRef.current = null
    if (t.active) {
      suppressClickRef.current = true
      window.setTimeout(() => { suppressClickRef.current = false }, 400)
      setDragId(null)
      setDragOverStage(null)
      if (commit && t.over && t.over !== t.fromStage) patchDeal(t.id, { stageId: t.over })
    }
  }

  // Слушатель на документе (не через React): только так можно отменить прокрутку страницы, пока карточку ведут пальцем.
  function onTouchMoveDoc(e: TouchEvent) {
    const t = touchRef.current
    const p = e.touches[0]
    if (!t || !p) return
    if (!t.active) {
      // Палец сдвинулся до срабатывания долгого нажатия — это прокрутка, а не перенос.
      if (Math.hypot(p.clientX - t.x, p.clientY - t.y) > 10) endTouchDrag(false)
      return
    }
    e.preventDefault()
    if (t.ghost) t.ghost.style.transform = `translate(${p.clientX - 20}px, ${p.clientY - 20}px)`
    const over = stageUnder(p.clientX, p.clientY)
    if (over !== t.over) { t.over = over; setDragOverStage(over) }
    // У края экрана доска прокручивается сама — чтобы дотянуться до дальних колонок.
    const board = boardRef.current
    if (board) {
      const r = board.getBoundingClientRect()
      if (p.clientX < r.left + 40) board.scrollLeft -= 14
      else if (p.clientX > r.right - 40) board.scrollLeft += 14
    }
  }

  function onCardTouchStart(e: React.TouchEvent, deal: Deal) {
    if (selectMode || e.touches.length !== 1) return
    endTouchDrag(false)
    const p = e.touches[0]
    const t = { id: deal.id, fromStage: deal.stageId, x: p.clientX, y: p.clientY, timer: 0, active: false, ghost: null as HTMLDivElement | null, over: deal.stageId as string | null, move: onTouchMoveDoc }
    t.timer = window.setTimeout(() => {
      if (touchRef.current !== t) return
      t.active = true
      navigator.vibrate?.(20)
      const ghost = document.createElement('div')
      ghost.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;pointer-events:none;max-width:220px;padding:10px 14px;border-radius:14px;background:#ffffff;border:1px solid #e2e2e2;font:600 13px system-ui,sans-serif;color:#111;box-shadow:0 10px 24px rgba(0,0,0,.18);white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
      ghost.style.transform = `translate(${t.x - 20}px, ${t.y - 20}px)`
      ghost.textContent = deal.title
      document.body.appendChild(ghost)
      t.ghost = ghost
      setDragId(deal.id)
    }, 350)
    touchRef.current = t
    document.addEventListener('touchmove', t.move, { passive: false })
  }

  useEffect(() => () => endTouchDrag(false), []) // eslint-disable-line react-hooks/exhaustive-deps

  function handleDragStart(e: React.DragEvent, deal: Deal) {
    // Палец уже ведёт карточку нашим способом — родной перенос браузера (на Android включается тем же долгим нажатием) отменяем.
    if (touchRef.current) { e.preventDefault(); return }
    // Не даём событию всплыть до колонки: колонку тоже можно перетаскивать, и раньше она принимала перенос карточки
    // за перенос самой колонки — сделка не переезжала на другой этап.
    e.stopPropagation()
    e.dataTransfer.setData('text/plain', deal.id)
    setDragId(deal.id)
    setDragStageId(null)

    const ghost = document.createElement('div')
    ghost.style.cssText = 'position:fixed;top:-1000px;left:-1000px;max-width:220px;padding:10px 14px;border-radius:14px;background:#ffffff;border:1px solid #e2e2e2;font:600 13px system-ui,sans-serif;color:#111;box-shadow:0 10px 24px rgba(0,0,0,.18);white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
    ghost.textContent = deal.title
    document.body.appendChild(ghost)
    e.dataTransfer.setDragImage(ghost, 16, 16)
    setTimeout(() => document.body.removeChild(ghost), 0)
  }

  async function patchDeal(id: string, data: Record<string, unknown>) {
    setDeals((prev) => prev.map((d) => (d.id === id ? { ...d, ...data } as Deal : d)))
    const res = await fetch(`/api/deals/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    // Например, у этапа есть обязательные поля, а они не заполнены — показываем, что заполнить, и возвращаем карточку.
    if (!res.ok) {
      const json = await res.json().catch(() => ({}))
      if (json.message) alert(json.message)
    }
    load()
  }

  function toggleSelectMode() {
    setSelectMode((v) => !v)
    setSelectedIds(new Set())
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  async function runBulk(patch: Record<string, unknown>) {
    if (selectedIds.size === 0) return
    setBulkBusy(true)
    try {
      const res = await fetch('/api/deals/bulk', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealIds: Array.from(selectedIds), ...patch }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        if (json.message) alert(json.message)
      }
      else if ('assigneeId' in patch) markSelfAction()
      await load()
    } finally {
      setBulkBusy(false)
    }
  }

  async function runBulkDelete() {
    if (selectedIds.size === 0) return
    if (!confirm(t('deals.confirmBulkDelete', { count: selectedIds.size }))) return
    setBulkBusy(true)
    try {
      await fetch('/api/deals/bulk', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealIds: Array.from(selectedIds) }),
      })
      setSelectedIds(new Set())
      await load()
    } finally {
      setBulkBusy(false)
    }
  }

  // Название уже занято другим этапом этой воронки (сравниваем без регистра и пробелов по краям).
  const stageNameTaken = (name: string, pipelineStages: Stage[], exceptId?: string) =>
    pipelineStages.some((s) => s.id !== exceptId && s.name.trim().toLowerCase() === name.trim().toLowerCase())

  async function addStage(name = newStageName) {
    if (!name.trim()) return
    if (stageNameTaken(name, stages.filter((s) => pipelineStageIds.has(s.id)))) { alert(t('deals.stageExists')); return }
    const res = await fetch('/api/stages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, pipelineId: pipelineId || undefined, afterStageId: addingAfter === 'end' || !addingAfter ? undefined : addingAfter }),
    })
    if (!res.ok) { const j = await res.json().catch(() => ({})); alert(tr(j.message) || t('deals.stageExists')); return }
    setNewStageName('')
    setAddingAfter(null)
    load()
  }

  async function renameStage(id: string, name: string) {
    setRenamingId(null)
    const clean = name.trim()
    const current = stages.find((s) => s.id === id)
    if (!clean || current?.name === clean) return
    if (current && stageNameTaken(clean, stages.filter((s) => s.pipelineId === current.pipelineId), id)) { alert(t('deals.stageExists')); return }
    setStages((prev) => prev.map((s) => (s.id === id ? { ...s, name: clean } : s)))
    const res = await fetch(`/api/stages/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: clean }) })
    if (!res.ok) { const j = await res.json().catch(() => ({})); alert(tr(j.message) || t('deals.renameFailed')) }
    load()
  }

  async function updateStageHint(id: string, description: string) {
    setStages((prev) => prev.map((s) => (s.id === id ? { ...s, description } : s)))
    await fetch(`/api/stages/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description }) })
  }

  async function removeStage(id: string) {
    if (!confirm(t('deals.confirmRemoveStage'))) return
    const res = await fetch(`/api/stages/${id}`, { method: 'DELETE' })
    const json = await res.json()
    if (!res.ok) { alert(tr(json.message) || t('deals.removeFailed')); return }
    load()
  }

  // Перетаскивание самих колонок — бросаем колонку A на колонку B, A встаёт
  // сразу перед B (order = среднее между B и её предыдущей соседкой).
  async function dropStage(targetId: string) {
    if (!dragStageId || dragStageId === targetId) { setDragStageId(null); return }
    const sorted = [...stages].filter((s) => pipelineStageIds.has(s.id)).sort((a, b) => a.order - b.order)
    const targetIdx = sorted.findIndex((s) => s.id === targetId)
    const prev = sorted[targetIdx - 1]
    const target = sorted[targetIdx]
    const newOrder = prev && prev.id !== dragStageId ? (prev.order + target.order) / 2 : target.order - 100
    setDragStageId(null)
    await fetch(`/api/stages/${dragStageId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order: newOrder }) })
    load()
  }

  const allSortedStages = [...stages].sort((a, b) => a.order - b.order)
  const sortedStages = allSortedStages.filter((s) => pipelineStageIds.has(s.id))
  // Выбор этапа в строке списка: только этапы воронки самой сделки. Перенос в другую воронку — в карточке сделки,
  // отдельной кнопкой: раньше этапы всех воронок шли одним списком, и сделка молча «уезжала» в чужую воронку.
  const stageOptionsFor = (pid: string | undefined) =>
    allSortedStages.filter((s) => !pid || s.pipelineId === pid).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)

  return (
    <div className="rounded-[28px] border border-border bg-card p-4">
      {(pipelines.length > 1 || isAdmin) && (
        <div className="mb-3 flex items-center gap-1 overflow-x-auto px-1 pb-1">
          {pipelines.map((p) => (
            <button
              key={p.id}
              onClick={() => setPipelineId(p.id)}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${pipelineId === p.id ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
            >
              {p.name}
              {pipelineId === p.id && isAdmin && (
                <span role="button" title={t('deals.pipelineSettings')} aria-label={t('deals.pipelineSettings')} onClick={(e) => { e.stopPropagation(); setPipelineSettingsFor(p.id) }} className="-mr-1.5 grid size-6 place-items-center rounded-full hover:bg-white/15"><Settings2 className="size-3.5" /></span>
              )}
            </button>
          ))}
          {isAdmin && newPipeline === null && (
            <button onClick={() => { setNewPipeline(''); setNewPipelineError('') }} className="flex h-9 shrink-0 items-center gap-1 rounded-full border border-dashed border-border px-3 text-xs font-semibold text-muted-foreground hover:border-primary/40 hover:text-primary">
              <Plus className="size-3.5" />{t('deals.addPipeline')}
            </button>
          )}
          {isAdmin && newPipeline !== null && (
            <form onSubmit={(e) => { e.preventDefault(); addPipeline() }} className="flex shrink-0 items-center gap-1">
              <input autoFocus value={newPipeline} maxLength={60} onChange={(e) => { setNewPipeline(e.target.value); setNewPipelineError('') }}
                onKeyDown={(e) => { if (e.key === 'Escape') setNewPipeline(null) }}
                placeholder={tr("Например, «Производство»")} aria-label={tr("Название новой воронки")}
                className={`h-9 w-52 rounded-full border bg-background px-3 text-sm outline-none focus:border-primary ${newPipelineError ? 'border-red-400' : 'border-border'}`} />
              <button type="submit" disabled={!newPipeline.trim() || creatingPipeline} className="h-9 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50">{tr("Создать")}</button>
              <button type="button" onClick={() => setNewPipeline(null)} className="h-9 rounded-full px-2 text-xs text-muted-foreground hover:bg-muted">{tr("Отмена")}</button>
              {newPipelineError && <span className="whitespace-nowrap text-xs text-red-600">{newPipelineError}</span>}
            </form>
          )}
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-2 px-1">
        <div className="relative w-full sm:w-auto">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('deals.searchPlaceholder')}
            className="h-9 w-full rounded-full border border-border bg-background pl-8 pr-3 text-xs outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30 sm:w-56"
          />
        </div>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as keyof typeof SORTS)} className="h-9 rounded-full border border-border bg-background px-3 text-xs outline-none focus:border-primary">
          <option value="recent">{t('deals.sortRecent')}</option>
          <option value="oldest">{t('deals.sortOldest')}</option>
          <option value="budgetDesc">{t('deals.sortBudgetDesc')}</option>
          <option value="budgetAsc">{t('deals.sortBudgetAsc')}</option>
        </select>
        {members.length > 0 && (
          <select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className="h-9 rounded-full border border-border bg-background px-3 text-xs outline-none focus:border-primary">
            <option value="">{t('deals.anyAssignee')}</option>
            <option value="none">{t('deals.noAssignee')}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
          </select>
        )}
        <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="h-9 rounded-full border border-border bg-background px-3 text-xs outline-none focus:border-primary">
          <option value="">{t('deals.anyStage')}</option>
          {sortedStages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {allTags.length > 0 && (
          <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className="h-9 rounded-full border border-border bg-background px-3 text-xs outline-none focus:border-primary">
            <option value="">{t('deals.anyTag')}</option>
            {allTags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </select>
        )}
        <button onClick={() => setCreatingOpen(true)} className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition active:scale-[0.97]">
          <Plus className="size-3.5" />{t('deals.createDeal')}
        </button>
        <button
          onClick={toggleSelectMode}
          className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition active:scale-[0.97] ${selectMode ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground hover:text-foreground'}`}
        >
          {selectMode ? <CheckSquare className="size-3.5" /> : <Square className="size-3.5" />}
          {t('deals.selectMode')}
        </button>
        <div className="ml-auto inline-flex rounded-full border border-border bg-background p-1">
          <button
            onClick={() => setViewMode('kanban')}
            title={t('deals.kanban')}
            className={`grid size-7 place-items-center rounded-full transition ${viewMode === 'kanban' ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <LayoutGrid className="size-3.5" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            title={t('deals.list')}
            className={`grid size-7 place-items-center rounded-full transition ${viewMode === 'list' ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <Rows3 className="size-3.5" />
          </button>
        </div>
      </div>

      {viewMode === 'kanban' ? (
      <div ref={boardRef} className="flex items-stretch gap-0 overflow-x-auto pb-2">
        {sortedStages.map((stage) => {
          const stageDeals = filteredDeals.filter((d) => d.stageId === stage.id)
          const isDragOver = dragOverStage === stage.id
          return (
            <div key={stage.id} className="flex shrink-0 items-start">
            <div
              draggable={renamingId !== stage.id}
              onDragStart={(e) => {
                // Колонку тащим только за саму колонку (заголовок), а не когда тащат карточку внутри неё.
                if (e.target !== e.currentTarget) return
                e.stopPropagation()
                setDragStageId(stage.id)
              }}
              onDragEnd={() => setDragStageId(null)}
              data-stage-col={stage.id}
              onDragOver={(e) => {
                // Явно говорим браузеру «сюда можно переместить»: иначе Chrome на Windows показывал 🚫 и бросок не срабатывал.
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                setDragOverStage(stage.id)
              }}
              onDragLeave={() => setDragOverStage((s) => (s === stage.id ? null : s))}
              onDrop={(e) => {
                e.preventDefault()
                setDragOverStage(null)
                if (dragStageId) { dropStage(stage.id); return }
                // id сделки — из данных переноса, а если браузер их не отдал — из состояния доски.
                const id = e.dataTransfer.getData('text/plain') || dragId
                setDragId(null)
                const deal = id ? deals.find((d) => d.id === id) : null
                if (deal && deal.stageId !== stage.id) patchDeal(deal.id, { stageId: stage.id })
              }}
              className={`w-64 shrink-0 self-stretch rounded-2xl transition ${isDragOver ? 'bg-primary/10 ring-2 ring-primary/40' : ''}`}
            >
              <div className="mb-1.5 flex cursor-grab items-center justify-between px-2 pt-2 active:cursor-grabbing">
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  {renamingId === stage.id ? (
                    <InlineInput initial={stage.name} placeholder={t('deals.stageNamePlaceholder')} saveOnOutside onSave={(v) => renameStage(stage.id, v)} onCancel={() => setRenamingId(null)} />
                  ) : (
                    <h4 onDoubleClick={() => setRenamingId(stage.id)} title={t('deals.renameHint')} className="cursor-text truncate text-sm font-semibold">{stage.name}</h4>
                  )}
                  <button
                    onClick={(e) => { e.stopPropagation(); setHintOpenFor(hintOpenFor === stage.id ? null : stage.id) }}
                    data-stage-hint-toggle
                    title={t('deals.stageHint')}
                    className={`grid size-5 shrink-0 place-items-center rounded-full transition ${stage.description || stage.requiredFields?.length ? 'text-primary' : 'text-muted-foreground/50 hover:text-muted-foreground'}`}
                  >
                    <Info className="size-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-muted-foreground">{stageDeals.length}</span>
                  <StageMenu
                    labels={{ actions: t('deals.stageActions'), rename: t('deals.rename'), hint: t('deals.hintAndRequired'), del: t('deals.deleteStage') }}
                    onRename={() => setRenamingId(stage.id)}
                    onHint={() => setHintOpenFor(stage.id)}
                    onDelete={() => removeStage(stage.id)}
                  />
                </div>
              </div>
              {hintOpenFor === stage.id && (
                <div data-stage-hint className="mx-2 mb-2 rounded-xl border border-primary/20 bg-primary/5 p-2.5" onClick={(e) => e.stopPropagation()}>
                  <textarea
                    defaultValue={stage.description ?? ''}
                    onBlur={(e) => updateStageHint(stage.id, e.target.value)}
                    placeholder={t('deals.stageHintPlaceholder')}
                    rows={4}
                    className="w-full resize-none rounded-lg border-none bg-transparent text-xs leading-relaxed outline-none placeholder:text-muted-foreground"
                  />
                  {isAdmin && !stage.isLost && (
                    <div className="mt-2 border-t border-primary/15 pt-2">
                      <p className="text-[11px] font-semibold text-muted-foreground">{t('deals.requiredTitle')}</p>
                      <div className="mt-1 flex flex-col gap-1">
                        {[...REQUIREMENTS, ...dealFields.filter((f) => visibleInPipeline(f.pipelineIds, stage.pipelineId) || stage.requiredFields.includes(`field:${f.id}`)).map((f) => [`field:${f.id}`, f.name] as [string, string])].map(([key, label]) => (
                          <label key={key} className="flex items-center gap-1.5 text-[11px]">
                            <input
                              type="checkbox"
                              checked={stage.requiredFields.includes(key)}
                              onChange={(e) => updateStageRequirements(stage.id, e.target.checked ? [...stage.requiredFields, key] : stage.requiredFields.filter((k) => k !== key))}
                              className="size-3.5"
                            />
                            {tr(label)}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
              <div className="flex flex-col gap-2 px-2 pb-2">
                {stageDeals.slice(0, colLimit[stage.id] ?? COL_STEP).map((deal) => {
                  const stale = isStaleDeal(deal, stage)
                  const noTask = hasNoOpenTask(deal, stage)
                  const debt = dealDebt(deal, stage)
                  const paidFull = !!deal.budget && (deal.paid ?? 0) >= deal.budget
                  const unassigned = !deal.assignee && !stage.isWon && !stage.isLost
                  return (
                    <div
                      key={deal.id}
                      draggable={!selectMode}
                      onDragStart={(e) => handleDragStart(e, deal)}
                      onDragEnd={() => setDragId(null)}
                      onTouchStart={(e) => onCardTouchStart(e, deal)}
                      onTouchEnd={() => endTouchDrag(true)}
                      onTouchCancel={() => endTouchDrag(false)}
                      onContextMenu={(e) => { if (touchRef.current) e.preventDefault() }}
                      onClick={() => { if (suppressClickRef.current) return; if (selectMode) toggleSelected(deal.id); else setOpenId(deal.id) }}
                      className={`relative select-none rounded-2xl border p-3 text-left text-sm transition [-webkit-touch-callout:none] hover:shadow-[0_12px_28px_-16px_var(--primary)] ${selectMode ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'} ${selectedIds.has(deal.id) ? 'border-primary bg-primary/5' : 'border-border bg-background hover:border-primary/40'} ${stale ? 'border-l-[3px] !border-l-amber-400' : ''} ${dragId === deal.id ? 'opacity-40' : ''}`}
                    >
                      {selectMode && (
                        <span className={`absolute right-2 top-2 grid size-5 place-items-center rounded-md border ${selectedIds.has(deal.id) ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background'}`}>
                          {selectedIds.has(deal.id) && <CheckSquare className="size-3" />}
                        </span>
                      )}
                      <p className="font-medium">{deal.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{phoneLabel(deal.contact.waId)}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted-foreground/70">{deal.code}</p>
                      {deal.tags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {deal.tags.map((t) => <span key={t.id} className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-white" style={{ backgroundColor: t.color }}>{t.name}</span>)}
                        </div>
                      )}
                      {(stale || noTask || debt > 0 || paidFull || unassigned) && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {stale && (
                            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-600" title={t('deals.staleHint')}>
                              <Clock className="size-2.5" />{t('deals.staleBadge')}
                            </span>
                          )}
                          {noTask && (
                            <span className="flex items-center gap-1 rounded-full bg-red-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-red-600" title={t('deals.noTaskHint')}>
                              <AlertCircle className="size-2.5" />{t('deals.noTaskBadge')}
                            </span>
                          )}
                          {debt > 0 && (
                            <span className="rounded-full bg-red-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-red-600" title={tr('Оплачено {0} из {1}', money(deal.paid ?? 0, locale) ?? '0', money(deal.budget, locale) ?? '')}>
                              {tr('Долг {0}', money(debt, locale) ?? '')}
                            </span>
                          )}
                          {paidFull && <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">{tr('Оплачено')}</span>}
                          {unassigned && <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-700">{tr('Без ответственного')}</span>}
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between">
                        {deal.budget != null ? <span className="text-xs font-semibold text-primary">{money(deal.budget, locale)}</span> : <span />}
                        {deal.assignee && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">{deal.assignee.name || deal.assignee.email.split('@')[0]}</span>}
                      </div>
                    </div>
                  )
                })}
                {stageDeals.length > (colLimit[stage.id] ?? COL_STEP) && (
                  <button onClick={() => setColLimit((m) => ({ ...m, [stage.id]: (m[stage.id] ?? COL_STEP) + COL_STEP }))} className="rounded-2xl border border-dashed border-border p-2 text-xs font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-primary">
                    {t('deals.showMore', { count: stageDeals.length - (colLimit[stage.id] ?? COL_STEP) })}
                  </button>
                )}
                {stageDeals.length === 0 && <div className="rounded-2xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">{t('deals.empty')}</div>}
              </div>
            </div>
            {/* «+» между колонками: новый этап сразу после этого */}
            {addingAfter === stage.id ? (
              <div className="ml-4 w-64 shrink-0 rounded-2xl border border-dashed border-primary/40 p-2">
                <InlineInput placeholder={t('deals.stageNamePlaceholder')} onSave={(v) => addStage(v)} onCancel={() => setAddingAfter(null)} />
                <p className="mt-1 px-1 text-[10px] text-muted-foreground">{t('deals.enterAdd')}</p>
              </div>
            ) : (
              <button
                onClick={() => { setAddingAfter(stage.id); setNewStageName('') }}
                title={t('deals.addStageAfter')}
                aria-label={t('deals.addStageAfter')}
                className="mx-1 mt-2 grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground/40 transition hover:bg-primary/10 hover:text-primary"
              >
                <Plus className="size-4" />
              </button>
            )}
            </div>
          )
        })}

        <div className="w-64 shrink-0 pt-2">
          {addingAfter === 'end' ? (
            <div className="rounded-2xl border border-dashed border-primary/40 p-2">
              <InlineInput placeholder={t('deals.stageNamePlaceholder')} onSave={(v) => addStage(v)} onCancel={() => setAddingAfter(null)} />
              <p className="mt-1 px-1 text-[10px] text-muted-foreground">{t('deals.enterAdd')}</p>
            </div>
          ) : (
            <button onClick={() => { setAddingAfter('end'); setNewStageName('') }} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border p-3 text-xs font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-primary">
              <Plus className="size-4" />{t('deals.addColumn')}
            </button>
          )}
        </div>
      </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                {selectMode && <th className="w-8 p-3" />}
                <th className="p-3">{t('deals.colDeal')}</th>
                <th className="p-3">{t('deals.colStage')}</th>
                <th className="p-3">{t('deals.colAssignee')}</th>
                <th className="p-3">{t('deals.colBudget')}</th>
                <th className="p-3">{t('deals.colUpdated')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredDeals.slice(0, listLimit).map((deal) => {
                const stage = stages.find((s) => s.id === deal.stageId)
                const stale = isStaleDeal(deal, stage)
                const noTask = hasNoOpenTask(deal, stage)
                const debt = dealDebt(deal, stage)
                const paidFull = !!deal.budget && (deal.paid ?? 0) >= deal.budget
                const unassigned = !deal.assignee && !!stage && !stage.isWon && !stage.isLost
                return (
                  <tr key={deal.id} onClick={() => (selectMode ? toggleSelected(deal.id) : setOpenId(deal.id))} className={`cursor-pointer border-b border-border last:border-0 transition hover:bg-muted ${selectedIds.has(deal.id) ? 'bg-primary/5' : ''} ${stale ? 'border-l-[3px] border-l-amber-400' : ''}`}>
                    {selectMode && (
                      <td className="p-3">
                        <span className={`grid size-5 place-items-center rounded-md border ${selectedIds.has(deal.id) ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background'}`}>
                          {selectedIds.has(deal.id) && <CheckSquare className="size-3" />}
                        </span>
                      </td>
                    )}
                    <td className="p-3">
                      <p className="font-medium">{deal.title}</p>
                      <p className="text-xs text-muted-foreground">{deal.contact.name || phoneLabel(deal.contact.waId)} · <span className="font-mono text-muted-foreground/70">{deal.code}</span></p>
                      {deal.tags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {deal.tags.map((t) => <span key={t.id} className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-white" style={{ backgroundColor: t.color }}>{t.name}</span>)}
                        </div>
                      )}
                      {(stale || noTask || debt > 0 || paidFull || unassigned) && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {stale && (
                            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-600" title={t('deals.staleHint')}>
                              <Clock className="size-2.5" />{t('deals.staleBadge')}
                            </span>
                          )}
                          {noTask && (
                            <span className="flex items-center gap-1 rounded-full bg-red-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-red-600" title={t('deals.noTaskHint')}>
                              <AlertCircle className="size-2.5" />{t('deals.noTaskBadge')}
                            </span>
                          )}
                          {debt > 0 && (
                            <span className="rounded-full bg-red-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-red-600" title={tr('Оплачено {0} из {1}', money(deal.paid ?? 0, locale) ?? '0', money(deal.budget, locale) ?? '')}>
                              {tr('Долг {0}', money(debt, locale) ?? '')}
                            </span>
                          )}
                          {paidFull && <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">{tr('Оплачено')}</span>}
                          {unassigned && <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-700">{tr('Без ответственного')}</span>}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <select
                        value={deal.stageId}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => patchDeal(deal.id, { stageId: e.target.value })}
                        className={`h-8 rounded-full border px-2.5 text-xs font-semibold outline-none ${stage?.isWon ? 'border-primary/30 bg-primary/10 text-primary' : stage?.isLost ? 'border-red-200 bg-red-50 text-red-600' : 'border-border bg-background'}`}
                      >
                        {stageOptionsFor(stage?.pipelineId)}
                      </select>
                    </td>
                    <td className="p-3">
                      {deal.assignee ? <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">{deal.assignee.name || deal.assignee.email.split('@')[0]}</span> : <span className="text-xs text-muted-foreground">—</span>}
                    </td>
                    <td className="p-3 tabular-nums">{deal.budget != null ? money(deal.budget, locale) : '—'}</td>
                    <td className="p-3 text-xs text-muted-foreground">{new Date(deal.updatedAt).toLocaleDateString(INTL_LOCALE[locale])}</td>
                  </tr>
                )
              })}
              {filteredDeals.length === 0 && (
                <tr><td colSpan={selectMode ? 6 : 5} className="p-6 text-center text-sm text-muted-foreground">{t('common.nothingFound')}</td></tr>
              )}
            </tbody>
          </table>
          {filteredDeals.length > listLimit && (
            <button onClick={() => setListLimit((n) => n + LIST_STEP)} className="mx-auto my-3 block rounded-full border border-border px-4 py-1.5 text-xs font-semibold text-muted-foreground transition hover:bg-muted">
              {t('deals.showMore', { count: filteredDeals.length - listLimit })}
            </button>
          )}
        </div>
      )}

      {selectMode && selectedIds.size > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-4">
          <div className="flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3 shadow-2xl">
            <span className="shrink-0 rounded-full bg-primary/15 px-3 py-1.5 text-xs font-semibold text-primary">{t('deals.selectedCount', { count: selectedIds.size })}</span>

            <select
              defaultValue=""
              disabled={bulkBusy}
              onChange={(e) => { if (e.target.value) { runBulk({ stageId: e.target.value }); e.target.value = '' } }}
              className="h-9 rounded-full border border-border bg-background px-3 text-xs outline-none focus:border-primary"
            >
              <option value="" disabled>{t('deals.bulkStage')}</option>
              {sortedStages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>

            <select
              defaultValue=""
              disabled={bulkBusy}
              onChange={(e) => { if (e.target.value) { runBulk({ assigneeId: e.target.value === 'none' ? null : e.target.value }); e.target.value = '' } }}
              className="h-9 rounded-full border border-border bg-background px-3 text-xs outline-none focus:border-primary"
            >
              <option value="" disabled>{t('deals.bulkAssignee')}</option>
              <option value="none">{t('deals.noAssignee')}</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
            </select>

            {allTags.length > 0 && (
              <div className="flex items-center gap-1">
                <select value={bulkTagId} disabled={bulkBusy} onChange={(e) => setBulkTagId(e.target.value)} className="h-9 rounded-full border border-border bg-background px-3 text-xs outline-none focus:border-primary">
                  <option value="">{t('deals.bulkAddTag')}</option>
                  {allTags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
                </select>
                <button
                  disabled={bulkBusy || !bulkTagId}
                  onClick={() => { runBulk({ addTagId: bulkTagId }); setBulkTagId('') }}
                  className="h-9 rounded-full bg-ink px-3 text-xs font-semibold text-ink-foreground disabled:opacity-40"
                >
                  {t('deals.bulkApply')}
                </button>
              </div>
            )}

            {dealFields.length > 0 && (
              <div className="flex items-center gap-1">
                <select value={bulkFieldId} disabled={bulkBusy} onChange={(e) => setBulkFieldId(e.target.value)} className="h-9 rounded-full border border-border bg-background px-3 text-xs outline-none focus:border-primary">
                  <option value="">{t('deals.bulkField')}</option>
                  {dealFields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                {bulkFieldId && (
                  <input
                    value={bulkFieldValue}
                    disabled={bulkBusy}
                    onChange={(e) => setBulkFieldValue(e.target.value)}
                    placeholder={t('deals.bulkFieldValuePlaceholder')}
                    className="h-9 w-32 rounded-full border border-border bg-background px-3 text-xs outline-none focus:border-primary"
                  />
                )}
                <button
                  disabled={bulkBusy || !bulkFieldId}
                  onClick={() => { runBulk({ customField: { fieldId: bulkFieldId, value: bulkFieldValue } }); setBulkFieldId(''); setBulkFieldValue('') }}
                  className="h-9 rounded-full bg-ink px-3 text-xs font-semibold text-ink-foreground disabled:opacity-40"
                >
                  {t('deals.bulkApply')}
                </button>
              </div>
            )}

            {isAdmin && (
              <button disabled={bulkBusy} onClick={runBulkDelete} className="h-9 shrink-0 rounded-full border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-600 transition hover:bg-red-100 disabled:opacity-40">
                {t('deals.bulkDelete')}
              </button>
            )}

            <button onClick={() => setSelectedIds(new Set())} className="ml-auto h-9 shrink-0 rounded-full px-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted">
              {t('deals.bulkCancel')}
            </button>
          </div>
        </div>
      )}

      {pipelineSettingsFor && (
        <PipelineSettings
          pipelineId={pipelineSettingsFor}
          onClose={() => setPipelineSettingsFor(null)}
          onChanged={(deletedId) => { if (deletedId) setPipelineIdState(''); load() }}
        />
      )}

      {openId && <DealEditor dealId={openId} canDelete={isAdmin} onClose={() => setOpenId(null)} onChanged={load} />}

      {creatingOpen && (
        <CreateDealModal
          stages={sortedStages}
          members={members}
          currentUserId={currentUserId}
          onClose={() => setCreatingOpen(false)}
          onCreated={() => { setCreatingOpen(false); load() }}
        />
      )}
    </div>
  )
}

// Поле ввода названия этапа: Enter — сохранить, Esc — отмена, клик мимо — отмена (или сохранить при переименовании).
function InlineInput({ initial = '', placeholder, saveOnOutside = false, onSave, onCancel }: { initial?: string; placeholder: string; saveOnOutside?: boolean; onSave: (v: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  const latest = useRef({ value, onSave, onCancel, saveOnOutside })
  latest.current = { value, onSave, onCancel, saveOnOutside }
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        const l = latest.current
        if (l.saveOnOutside && l.value.trim()) l.onSave(l.value)
        else l.onCancel()
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])
  return (
    <input
      ref={ref}
      value={value}
      onChange={(e) => setValue(e.target.value.slice(0, 60))}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && value.trim()) onSave(value)
        if (e.key === 'Escape') onCancel()
      }}
      onClick={(e) => e.stopPropagation()}
      placeholder={placeholder}
      className="h-8 w-full min-w-0 rounded-lg border border-primary bg-background px-2 text-sm font-semibold outline-none"
    />
  )
}

// Меню этапа вместо крестика: переименовать, подсказка и обязательные поля, удалить (с подтверждением).
function StageMenu({ labels, onRename, onHint, onDelete }: { labels: { actions: string; rename: string; hint: string; del: string }; onRename: () => void; onHint: () => void; onDelete: () => void }) {
  // Меню рисуется поверх страницы (position: fixed у кнопки): доска прокручивается по горизонтали и обрезала бы его.
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const open = !!pos
  const setOpen = (v: boolean) => { if (!v) setPos(null) }
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setPos(null) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null) }
    const onScroll = () => setPos(null)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open])
  const item = 'flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium transition hover:bg-muted'
  const pick = (fn: () => void) => () => { setOpen(false); fn() }
  return (
    <div ref={ref} className="relative">
      <button
        onClick={(e) => {
          e.stopPropagation()
          if (pos) { setPos(null); return }
          const r = e.currentTarget.getBoundingClientRect()
          setPos({ top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) })
        }}
        title={labels.actions}
        aria-label={labels.actions}
        className="grid size-6 place-items-center rounded-full text-muted-foreground/70 transition hover:bg-muted hover:text-foreground"
      >
        <MoreHorizontal className="size-4" />
      </button>
      {pos && (
        <div style={{ top: pos.top, right: pos.right }} className="fixed z-50 w-56 overflow-hidden rounded-xl border border-border bg-card shadow-lg" onClick={(e) => e.stopPropagation()}>
          <button onClick={pick(onRename)} className={item}><Pencil className="size-3.5 text-muted-foreground" />{labels.rename}</button>
          <button onClick={pick(onHint)} className={item}><Info className="size-3.5 text-muted-foreground" />{labels.hint}</button>
          <div className="border-t border-border" />
          <button onClick={pick(onDelete)} className={`${item} text-red-600 hover:bg-red-50`}><Trash2 className="size-3.5" />{labels.del}</button>
        </div>
      )}
    </div>
  )
}
