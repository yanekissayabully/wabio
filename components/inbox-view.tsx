'use client'

import { EscapeClose } from '@/components/escape-close'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent, useCallback } from 'react'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { Send, Briefcase, IdCard, Paperclip, Forward, FileText, X, User, Search, Mic, Trash2, Pin, FolderPlus, Plus, Pencil, Folder as FolderIcon, StickyNote, ArrowLeft, Inbox, MoreVertical, Info, SquareSlash, FileSignature, Wallet, Package, Clock, AlertCircle } from 'lucide-react'
import { DealEditor } from '@/components/deal-editor'
import { ContactEditor } from '@/components/contact-editor'
import { TagT } from '@/components/tag-picker'
import { blobToMp3, extFromMime } from '@/lib/voice-encode'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'
import type { Locale } from '@/lib/i18n/translations'
import { QuickRepliesPicker, type QuickReplyPick, type TemplateT } from '@/components/quick-replies-picker'
import { TemplateVariablesForm } from '@/components/template-variables-form'
import { extractTemplateVariables, renderTemplateBody } from '@/lib/templates'
import { MAX_UPLOAD_BYTES, compressImage } from '@/lib/client-image'
import { phoneMatches } from '@/lib/phone'
import { CHATS_CHANGED_EVENT } from '@/lib/notify-bus'
import { AiAgentBar, AiDraftButton, AiSummaryBar, VoiceTranscript } from '@/components/ai-chat-tools'
import { DocumentsModal } from '@/components/documents-modal'
import { PaymentsModal } from '@/components/payments-modal'
import { SendProductsModal } from '@/components/send-products-modal'

type Message = {
  id: string
  direction: 'INBOUND' | 'OUTBOUND'
  body: string | null
  type: string
  status: string | null
  error: string | null
  mediaId: string | null
  mediaMimeType: string | null
  mediaFilename: string | null
  isVoiceNote: boolean
  transcript?: string | null
  automated?: boolean // бот/автоматизация/рассылка — не ответ человека
  createdAt: string
  senderName: string | null
  replyTo?: { id: string; direction: string; type: string; body: string | null; mediaId: string | null } | null
}

type Contact = {
  id: string
  waId: string
  channel: 'WHATSAPP' | 'INSTAGRAM' | 'TELEGRAM'
  username: string | null
  name: string | null
  code: string
  lastMessageAt: string | null
  messages: Message[]
  whatsappAccountId: string
  messagesLoaded?: boolean // сервер прислал историю этого чата (последние ~150); у остальных — только последнее сообщение
  hasOlderMessages?: boolean
  dealId: string | null
  dealIsWorkingChat: boolean
  chatStatus: string | null
  assigneeId: string | null
  assigneeName: string | null
  pinned: boolean
  tags: TagT[]
}

type CompanyGroup = {
  id: string
  name: string
  contacts: Contact[]
  hasMore?: boolean // есть чаты дальше первой порции (догружаются кнопкой, /api/chats/list)
  nextOffset?: number
}

// Клиент ждёт ответа: после его сообщения человек ещё не ответил (автоответ бота не считается), чат не закрыт и не
// рабочий. Сервер (/api/chats/attention) считает то же по всей переписке; здесь — чтобы чат уходил из вкладки сразу.
function isAwaitingReply(c: Contact) {
  const last = c.messages[c.messages.length - 1]
  return !!last && !(last.direction === 'OUTBOUND' && !last.automated) && !c.dealIsWorkingChat && c.chatStatus !== 'CLOSED' && c.chatStatus !== 'ARCHIVED'
}

const RENDER_STEP = 80 // сколько строк списка рисовать за раз; дальше — по мере прокрутки

type DealNote = {
  id: string
  text: string
  createdAt: string
  author: { id: string; name: string | null; email: string } | null
}

type TeamMember = { id: string; name: string | null; email: string }
type Folder = { id: string; name: string; order: number; contactIds: string[] }

const MEDIA_TYPES = new Set(['image', 'video', 'audio', 'document'])

// Как подписать контакт: имя, иначе для WhatsApp — номер, для Instagram — @username
// (waId у Instagram-контакта вида ig_..., в подписи его показывать нельзя).
function contactLabel(c: { name: string | null; waId: string; channel: string; username: string | null }) {
  if (c.name) return c.name
  if (c.channel === 'INSTAGRAM') return c.username ? `@${c.username}` : 'Instagram'
  if (c.channel === 'TELEGRAM') return c.username ? `@${c.username}` : 'Telegram'
  return `+${c.waId}`
}

// Время в компактной строке списка (мобильный вид) — как в мессенджерах:
// сегодняшние сообщения — время, более старые — короткая дата.
function formatListTime(iso: string, locale: Locale) {
  const d = new Date(iso)
  const now = new Date()
  const intlLocale = INTL_LOCALE[locale]
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString(intlLocale, { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString(intlLocale, { day: '2-digit', month: '2-digit' })
}

function statusLabels(t: (key: string) => string): Record<string, string> {
  return {
    IN_PROGRESS: t('inbox.status.inProgress'),
    WAITING_CLIENT: t('inbox.status.waitingClient'),
    PAUSED: t('inbox.status.paused'),
    CLOSED: t('inbox.status.closed'),
    ARCHIVED: t('inbox.status.archived'),
  }
}

function MediaBubble({ m, t }: { m: Message; t: (key: string) => string }) {
  const src = `/api/media/${m.id}`
  // Файл не отдаётся (у Meta истёк срок хранения) — вместо пустой битой картинки понятная подпись.
  const [failed, setFailed] = useState(false)
  if (failed && (m.type === 'image' || m.type === 'video' || m.type === 'audio')) {
    return (
      <span className="flex max-w-[240px] items-center gap-2 rounded-xl bg-background/60 px-3 py-2 text-xs text-muted-foreground">
        <FileText className="size-4 shrink-0" />
        {t('inbox.mediaUnavailable')}
      </span>
    )
  }
  if (m.type === 'image') return <img src={src} alt="" onError={() => setFailed(true)} className="max-w-[240px] rounded-xl" />
  if (m.type === 'video') return <video src={src} controls onError={() => setFailed(true)} className="max-w-[240px] rounded-xl" />
  if (m.type === 'audio') return <audio src={src} controls onError={() => setFailed(true)} className="max-w-[240px]" />
  return (
    <a href={src} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl bg-background/60 px-3 py-2 text-xs font-medium">
      <FileText className="size-4 shrink-0" />
      <span className="truncate">{m.mediaFilename || t('inbox.file')}</span>
    </a>
  )
}

export function InboxView({
  companies, teamMembers, isAdmin, initialFolders, layout,
}: { companies: CompanyGroup[]; teamMembers: TeamMember[]; isAdmin: boolean; initialFolders: Folder[]; layout?: 'mobile' | 'desktop' }) {
  const router = useRouter()
  const { t, locale, tr } = useLocale()
  const STATUS_LABELS = statusLabels(t)
  // Чаты, догруженные кнопкой «Загрузить ещё» или найденные поиском (их нет в первой порции с сервера).
  const [moreRows, setMoreRows] = useState<Record<string, Contact>>({})
  const [nextOffset, setNextOffset] = useState(companies[0]?.nextOffset ?? 0)
  const [hasMoreChats, setHasMoreChats] = useState(companies[0]?.hasMore ?? false)
  const [loadingMore, setLoadingMore] = useState(false)
  const companyName = companies[0]?.name ?? ''
  // Строки чатов, обновлённые точечно по сигналу опроса (CHATS_CHANGED_EVENT): новое сообщение, статус, ответственный.
  // row: null — чат больше не виден этому сотруднику. at — когда получены: если позже пришли свежие данные страницы
  // с сервера (router.refresh после действий пользователя), они главнее.
  const [liveRows, setLiveRows] = useState<Record<string, { row: Contact | null; at: number }>>({})
  const propsAtRef = useRef({ companies, at: Date.now() })
  if (propsAtRef.current.companies !== companies) propsAtRef.current = { companies, at: Date.now() }
  const propsAt = propsAtRef.current.at
  const allContactsRaw = useMemo(() => {
    const base = companies.flatMap((c) => c.contacts.map((contact) => ({ ...contact, companyName: c.name })))
    const seen = new Set(base.map((c) => c.id))
    // Свежие данные с сервера (первая порция) важнее ранее догруженных копий тех же чатов.
    const merged = [...base, ...Object.values(moreRows).filter((c) => !seen.has(c.id)).map((c) => ({ ...c, companyName }))]
    const fresh = Object.entries(liveRows).filter(([, l]) => l.at > propsAt)
    if (!fresh.length) return merged
    const live = new Map(fresh)
    const out = merged.flatMap((c) => {
      const l = live.get(c.id)
      if (!l) return [c]
      live.delete(c.id)
      return l.row ? [{ ...l.row, companyName }] : []
    })
    // Новые чаты, которых ещё не было в списке (первое сообщение от нового клиента).
    for (const [, l] of live) if (l.row) out.push({ ...l.row, companyName })
    return out
  }, [companies, moreRows, companyName, liveRows, propsAt])
  const allContactsRef = useRef(allContactsRaw)
  allContactsRef.current = allContactsRaw
  const selectedIdRef = useRef<string | null>(null)
  useEffect(() => {
    async function onChatsChanged(e: Event) {
      const ids = (e as CustomEvent<string[]>).detail
      if (!ids?.length) return
      const sel = selectedIdRef.current
      const d = await fetch(`/api/chats/list?ids=${ids.map(encodeURIComponent).join(',')}${sel ? `&selected=${encodeURIComponent(sel)}` : ''}`)
        .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      if (!d || !Array.isArray(d.rows)) return
      const rows = d.rows as Contact[]
      const current = new Map(allContactsRef.current.map((c) => [c.id, c]))
      const at = Date.now()
      setLiveRows((prev) => {
        const next = { ...prev }
        const returned = new Set<string>()
        for (const r of rows) {
          returned.add(r.id)
          const old = current.get(r.id)
          let row = r
          // Пришла строка без истории, а у нас этот чат уже открыт с перепиской — историю не теряем, добавляем новое.
          if (!r.messagesLoaded && old?.messagesLoaded) {
            const byId = new Map<string, Message>()
            for (const m of [...old.messages, ...r.messages]) byId.set(m.id, m)
            row = { ...r, messages: [...byId.values()].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()), messagesLoaded: true, hasOlderMessages: old.hasOlderMessages }
          }
          next[r.id] = { row, at }
        }
        for (const id of ids) if (!returned.has(id) && current.has(id)) next[id] = { row: null, at }
        return next
      })
    }
    window.addEventListener(CHATS_CHANGED_EVENT, onChatsChanged)
    return () => window.removeEventListener(CHATS_CHANGED_EVENT, onChatsChanged)
  }, [])

  const loadingMoreRef = useRef(false)
  async function loadMoreChats() {
    if (loadingMoreRef.current || !hasMoreChats) return
    loadingMoreRef.current = true
    setLoadingMore(true)
    try {
      const d = await fetch(`/api/chats/list?offset=${nextOffset}`).then((r) => (r.ok ? r.json() : null))
      if (d) {
        setMoreRows((prev) => { const next = { ...prev }; for (const r of d.rows as Contact[]) next[r.id] = r; return next })
        setNextOffset(d.nextOffset)
        setHasMoreChats(d.hasMore)
      }
    } finally {
      loadingMoreRef.current = false
      setLoadingMore(false)
    }
  }
  // Вкладки «Ждут ответа» / «Нужно действие»: множества чатов считает сервер (/api/chats/attention), потому что
  // список грузится порциями; строки, которых ещё нет на экране, догружаем. Обновляем по сигналу о новых
  // сообщениях (с паузой) и раз в минуту.
  const [attention, setAttention] = useState<{ waiting: Set<string>; action: Map<string, string[]> } | null>(null)
  const loadAttention = useCallback(async () => {
    const d = await fetch('/api/chats/attention').then((r) => (r.ok ? r.json() : null)).catch(() => null)
    if (!d) return
    const waiting = new Set<string>(d.waiting ?? [])
    const action = new Map<string, string[]>((d.action ?? []).map((a: { id: string; reasons: string[] }) => [a.id, a.reasons]))
    setAttention({ waiting, action })
    const have = new Set(allContactsRef.current.map((c) => c.id))
    const missing = [...new Set([...waiting, ...action.keys()])].filter((id) => !have.has(id))
    for (let i = 0; i < missing.length; i += 100) {
      const part = missing.slice(i, i + 100)
      const r = await fetch(`/api/chats/list?ids=${part.map(encodeURIComponent).join(',')}`).then((x) => (x.ok ? x.json() : null)).catch(() => null)
      if (r && Array.isArray(r.rows)) setMoreRows((prev) => { const next = { ...prev }; for (const row of r.rows as Contact[]) if (!next[row.id]) next[row.id] = row; return next })
    }
  }, [])
  useEffect(() => {
    loadAttention()
    let timer: ReturnType<typeof setTimeout> | null = null
    const onChanged = () => { if (timer) clearTimeout(timer); timer = setTimeout(loadAttention, 2000) }
    window.addEventListener(CHATS_CHANGED_EVENT, onChanged)
    const every = setInterval(loadAttention, 60_000)
    return () => { window.removeEventListener(CHATS_CHANGED_EVENT, onChanged); clearInterval(every); if (timer) clearTimeout(timer) }
  }, [loadAttention])

  // Единый выбор "вида" списка — раньше Клиенты/Рабочие чаты были отдельным
  // переключателем над папками, пользователь попросил объединить их в один
  // список: "Все чаты" / "Клиенты" / "Рабочие чаты" / <папка> — как в
  // Телеграме, где обычные папки и "Все чаты" в одном ряду.
  const [view, setView] = useState<'all' | 'clients' | 'working' | 'waiting' | 'action' | string>('all')
  const [search, setSearch] = useState('')
  // Поиск по тексту сообщений выполняет сервер (в браузере истории всех чатов больше нет).
  const [searchHits, setSearchHits] = useState<Set<string> | null>(null)
  // Пока сервер ищет — не пишем «Ничего не найдено» (найденное придёт через долю секунды).
  const [searchPending, setSearchPending] = useState(false)
  useEffect(() => {
    const q = search.trim()
    if (q.length < 2) { setSearchHits(null); setSearchPending(false); return }
    setSearchPending(true)
    const timer = setTimeout(() => {
      fetch(`/api/chats/search?q=${encodeURIComponent(q)}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
        if (!d) { setSearchHits(null); return }
        setSearchHits(new Set<string>(d.contactIds))
        // Найденные старые чаты, которых ещё нет в загруженной части списка, — показываем тоже.
        if (Array.isArray(d.rows) && d.rows.length) setMoreRows((prev) => { const next = { ...prev }; for (const r of d.rows as Contact[]) if (!next[r.id]) next[r.id] = r; return next })
      }).catch(() => null).finally(() => setSearchPending(false))
    }, 300)
    return () => clearTimeout(timer)
  }, [search])
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent')
  const [statusFilter, setStatusFilter] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('')

  // Папки и закрепление — личные, держим локальным состоянием для мгновенного
  // отклика в интерфейсе (плюс router.refresh() синхронизирует с сервером).
  const [folders, setFolders] = useState<Folder[]>(initialFolders)
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set(allContactsRaw.filter((c) => c.pinned).map((c) => c.id)))
  const [manageFoldersOpen, setManageFoldersOpen] = useState(false)
  const [folderPopoverFor, setFolderPopoverFor] = useState<string | null>(null)

  const allContacts = useMemo(() => allContactsRaw.map((c) => ({ ...c, pinned: pinnedIds.has(c.id) })), [allContactsRaw, pinnedIds])

  async function togglePin(contactId: string, pin: boolean) {
    setPinnedIds((prev) => { const next = new Set(prev); pin ? next.add(contactId) : next.delete(contactId); return next })
    await fetch(`/api/chat-pins/${contactId}`, { method: pin ? 'PUT' : 'DELETE' })
    router.refresh()
  }

  async function createFolder(name: string): Promise<Folder | null> {
    if (!name.trim()) return null
    const res = await fetch('/api/chat-folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })
    if (!res.ok) return null
    const { folder } = await res.json()
    setFolders((prev) => [...prev, folder])
    router.refresh()
    return folder
  }

  async function renameFolder(id: string, name: string) {
    if (!name.trim()) return
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, name } : f)))
    await fetch(`/api/chat-folders/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })
    router.refresh()
  }

  async function deleteFolder(id: string) {
    setFolders((prev) => prev.filter((f) => f.id !== id))
    if (view === id) setView('all')
    await fetch(`/api/chat-folders/${id}`, { method: 'DELETE' })
    router.refresh()
  }

  async function toggleContactInFolder(folderId: string, contactId: string, inFolder: boolean) {
    setFolders((prev) => prev.map((f) => (f.id === folderId
      ? { ...f, contactIds: inFolder ? [...f.contactIds, contactId] : f.contactIds.filter((id) => id !== contactId) }
      : f)))
    if (inFolder) {
      await fetch(`/api/chat-folders/${folderId}/contacts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contactId }) })
    } else {
      await fetch(`/api/chat-folders/${folderId}/contacts/${contactId}`, { method: 'DELETE' })
    }
    router.refresh()
  }

  const visibleContacts = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = allContacts
    if (view === 'clients') list = list.filter((c) => !c.dealIsWorkingChat)
    else if (view === 'working') list = list.filter((c) => c.dealIsWorkingChat)
    else if (view === 'waiting') list = list.filter((c) => attention?.waiting.has(c.id) && isAwaitingReply(c))
    else if (view === 'action') list = list.filter((c) => attention?.action.has(c.id))
    else if (view !== 'all') {
      // Иначе view — id пользовательской папки.
      const folder = folders.find((f) => f.id === view)
      const ids = new Set(folder?.contactIds ?? [])
      list = list.filter((c) => ids.has(c.id))
    }
    if (statusFilter) list = list.filter((c) => c.chatStatus === statusFilter)
    if (assigneeFilter) list = list.filter((c) => c.assigneeId === assigneeFilter)
    if (q) {
      list = list.filter((c) => {
        if ((c.name ?? '').toLowerCase().includes(q) || phoneMatches(c.waId, q)) return true
        if (searchHits?.has(c.id)) return true
        return c.messages.some((m) => m.body?.toLowerCase().includes(q))
      })
    }
    if (sortBy === 'name') {
      list = [...list].sort((a, b) => (a.name || a.waId).localeCompare(b.name || b.waId, 'ru'))
    } else {
      list = [...list].sort((a, b) => new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime())
    }
    // Закреплённые — всегда сверху, вне зависимости от выбранной сортировки.
    list = [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned))
    return list
  }, [allContacts, view, search, searchHits, sortBy, statusFilter, assigneeFilter, folders, attention])

  // Открытый чат живёт в URL (?chat=id), а не в чистом useState — пользователь
  // явно попросил "нормальную навигацию", не имитацию через перерисовку:
  // так у аппаратной кнопки "назад"/жеста на телефоне и у обычной кнопки
  // "назад" в приложении одно и то же поведение (реальная запись в истории
  // браузера), и ссылку на конкретный чат можно скопировать/обновить страницу.
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const selectedId = searchParams.get('chat')

  // Открыть чат — только сменить адрес (pushState): Next обновит ?chat= без запроса страницы на сервер, переписка
  // подгружается отдельным лёгким запросом (/api/chats/:id/messages). Раньше router.push перестраивал на сервере
  // весь инбокс со всеми чатами на каждый клик.
  function openChat(id: string) {
    const params = new URLSearchParams(searchParams.toString())
    params.set('chat', id)
    window.history.pushState(null, '', `${pathname}?${params.toString()}`)
  }

  function closeChat() {
    if (selectedId) window.history.back()
  }

  // Сколько строк списка рисуем: сначала RENDER_STEP, дальше — по мере прокрутки (обработчик прокрутки списка).
  const [renderCount, setRenderCount] = useState(RENDER_STEP)
  useEffect(() => { setRenderCount(RENDER_STEP) }, [view, search, statusFilter, assigneeFilter, sortBy])

  const [draft, setDraft] = useState('')
  const [docsOpen, setDocsOpen] = useState(false)
  const [payOpen, setPayOpen] = useState(false)
  const [productsOpen, setProductsOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  // Пикер "/шаблон" — открывается кнопкой или набором "/" в начале поля
  // ввода (как в Wazzup). pendingTemplate — выбран шаблон с переменными,
  // ждём значения перед отправкой.
  const [quickOpen, setQuickOpen] = useState(false)
  const closeQuick = useCallback(() => setQuickOpen(false), [])
  // Выбранный файл ждёт отправки: текст из поля ввода уйдёт подписью к нему (как в WhatsApp: фото + название + цена).
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const pendingPreview = useMemo(() => (pendingFile && pendingFile.type.startsWith('image/') ? URL.createObjectURL(pendingFile) : null), [pendingFile])
  useEffect(() => () => { if (pendingPreview) URL.revokeObjectURL(pendingPreview) }, [pendingPreview])
  useEffect(() => { setPendingFile(null) }, [selectedId])
  const [pendingTemplate, setPendingTemplate] = useState<TemplateT | null>(null)
  // Шаблон WhatsApp, вставленный в поле ввода: пока текст не менялся, кнопка "отправить"
  // шлёт его именно как шаблон (иначе Meta не пропустит вне 24-часового окна).
  const [draftTemplate, setDraftTemplate] = useState<{ template: TemplateT; variables: string[]; rendered: string } | null>(null)
  // Замок от повторной отправки: setSending асинхронный, и быстрые повторные Enter успевали
  // запустить отправку ещё раз (по одной на каждое нажатие).
  const sendLock = useRef(false)
  // Переключились на другой чат — вставленный шаблон больше не привязан (его значения были для другого клиента).
  useEffect(() => { setDraftTemplate(null) }, [selectedId])
  const [templateSending, setTemplateSending] = useState(false)
  const [cardOpen, setCardOpen] = useState(false)
  const [contactCardOpen, setContactCardOpen] = useState(false)
  const [forwardMessage, setForwardMessage] = useState<Message | null>(null)
  // На мобильном кнопки Контакт/Сделка/Заметка прячутся под "⋮" — в шапке
  // чата на телефоне и так мало места, пользователь прислал скриншот
  // Телеграма (там ровно так: имя + пара иконок, ничего лишнего).
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Примечания к сделке — внутренние заметки команды, показываются прямо в
  // ленте переписки (клиент их не видит и не получает в WhatsApp).
  const [notes, setNotes] = useState<DealNote[]>([])
  const [addingNote, setAddingNote] = useState(false)
  const [noteText, setNoteText] = useState('')
  const [savingNote, setSavingNote] = useState(false)

  // Запись голосового сообщения
  const [recording, setRecording] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const [encoding, setEncoding] = useState(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recordedChunksRef = useRef<Blob[]>([])
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const cancelledRef = useRef(false)

  useEffect(() => () => {
    if (recordTimerRef.current) clearInterval(recordTimerRef.current)
    if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop()
  }, [])

  const selected = visibleContacts.find((c) => c.id === selectedId) ?? visibleContacts[0]
  selectedIdRef.current = selected?.id ?? null

  // История чата. Сервер присылает полную переписку (последние ~150 сообщений) только у чата из ?chat=...,
  // у остальных — последнее сообщение. Если показан чат без истории (например, десктоп открывает первый чат
  // по умолчанию) или нужны более ранние сообщения — подгружаем отдельным запросом.
  const [extra, setExtra] = useState<Record<string, { messages: Message[]; hasMore: boolean }>>({})
  const [loadingOlder, setLoadingOlder] = useState(false)
  const requestedLatest = useRef<Set<string>>(new Set())
  const listRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const pendingScroll = useRef<{ prevHeight: number } | null>(null)

  useEffect(() => {
    if (!selected || selected.messagesLoaded || requestedLatest.current.has(selected.id)) return
    requestedLatest.current.add(selected.id)
    const id = selected.id
    fetch(`/api/chats/${id}/messages`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d) setExtra((prev) => ({ ...prev, [id]: { messages: d.messages, hasMore: d.hasMore } }))
    }).catch(() => null)
  }, [selected?.id, selected?.messagesLoaded])

  const selectedMessages = useMemo<Message[]>(() => {
    if (!selected) return []
    const byId = new Map<string, Message>()
    for (const m of [...(extra[selected.id]?.messages ?? []), ...selected.messages]) byId.set(m.id, m)
    return [...byId.values()].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  }, [selected, extra])
  const hasOlder = selected ? (extra[selected.id] ? extra[selected.id].hasMore : selected.hasOlderMessages ?? false) : false

  async function loadOlder() {
    if (!selected || loadingOlder || selectedMessages.length === 0) return
    const id = selected.id
    setLoadingOlder(true)
    const prevHeight = listRef.current?.scrollHeight ?? 0
    try {
      const res = await fetch(`/api/chats/${id}/messages?before=${encodeURIComponent(selectedMessages[0].createdAt)}`)
      if (!res.ok) return
      const d = await res.json()
      pendingScroll.current = { prevHeight } // после добавления сообщений сверху сохраняем положение прокрутки
      setExtra((prev) => ({ ...prev, [id]: { messages: [...d.messages, ...(prev[id]?.messages ?? [])], hasMore: d.hasMore } }))
    } finally {
      setLoadingOlder(false)
    }
  }

  // Прокрутка: при открытии чата — к последнему сообщению; новые сообщения прокручивают вниз, только если
  // человек и так внизу (не сбиваем его, если он читает историю); подгрузка сверху не сдвигает экран.
  useEffect(() => {
    stickToBottom.current = true
    requestAnimationFrame(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight })
  }, [selected?.id])
  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    if (pendingScroll.current) {
      el.scrollTop += el.scrollHeight - pendingScroll.current.prevHeight
      pendingScroll.current = null
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [selectedMessages.length])
  const workingCount = allContacts.filter((c) => c.dealIsWorkingChat).length
  const waitingCount = attention ? allContacts.filter((c) => attention.waiting.has(c.id) && isAwaitingReply(c)).length : 0
  const actionCount = attention?.action.size ?? 0

  useEffect(() => {
    if (!selected?.dealId) { setNotes([]); return }
    fetch(`/api/deals/${selected.dealId}/notes`).then((r) => (r.ok ? r.json() : null)).then((d) => setNotes(d?.notes ?? []))
  }, [selected?.dealId])

  // Единая лента: сообщения + примечания вперемешку по времени — как в
  // amoCRM, чтобы примечание не терялось где-то отдельно от переписки.
  const timeline = useMemo(() => {
    if (!selected) return []
    const msgItems = selectedMessages.map((m) => ({ kind: 'message' as const, at: m.createdAt, message: m }))
    const noteItems = notes.map((n) => ({ kind: 'note' as const, at: n.createdAt, note: n }))
    return [...msgItems, ...noteItems].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
  }, [selected, selectedMessages, notes])

  async function addNote() {
    if (!selected?.dealId || !noteText.trim()) return
    setSavingNote(true)
    try {
      const res = await fetch(`/api/deals/${selected.dealId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: noteText }),
      })
      if (res.ok) {
        const { note } = await res.json()
        setNotes((prev) => [...prev, note])
        setNoteText('')
        setAddingNote(false)
      }
    } finally {
      setSavingNote(false)
    }
  }

  async function removeNote(noteId: string) {
    if (!selected?.dealId) return
    setNotes((prev) => prev.filter((n) => n.id !== noteId))
    await fetch(`/api/deals/${selected.dealId}/notes/${noteId}`, { method: 'DELETE' })
  }

  // Окно 24 ч WhatsApp: считаем от последнего ВХОДЯЩЕГО сообщения клиента по всей загруженной переписке (в списке
  // чатов у контакта лежит только последнее сообщение — если оно наше, входящего там не видно). Пока история
  // не пришла, окно не объявляем закрытым.
  const historyReady = !!selected && (selected.messagesLoaded || !!extra[selected.id])
  const lastInboundAt = selectedMessages.filter((m) => m.direction === 'INBOUND').at(-1)?.createdAt
  const waMsLeft = lastInboundAt ? 24 * 3_600_000 - (Date.now() - new Date(lastInboundAt).getTime()) : -1
  const neverWrote = historyReady && !lastInboundAt && !hasOlder
  const waWindowClosed = selected?.channel === 'WHATSAPP' && historyReady && waMsLeft <= 0
  const waTimeLeft = (() => {
    const mins = Math.max(1, Math.floor(waMsLeft / 60_000))
    const h = Math.floor(mins / 60)
    const m = mins % 60
    const [hh, mm] = locale === 'en' ? ['h', 'min'] : locale === 'kk' ? ['сағ', 'мин'] : ['ч', 'мин']
    return h ? `${h} ${hh} ${m} ${mm}` : `${m} ${mm}`
  })()

  async function send() {
    if (sendLock.current) return
    sendLock.current = true
    try {
      if (pendingFile) await sendPendingFile()
      else if (draftTemplate && draft === draftTemplate.rendered) await sendTemplateNow(draftTemplate.template, draftTemplate.variables)
      else if (waWindowClosed) {
        // Обычный текст вне окна 24 ч WhatsApp не доставит — сразу объясняем и открываем шаблоны, а не молча ждём ошибку.
        setError(t('inbox.windowClosed'))
        setQuickOpen(true)
      } else await sendPlain()
    } finally {
      sendLock.current = false
    }
  }

  async function sendPlain() {
    if (!selected || !draft.trim()) return
    setSending(true)
    setError('')
    try {
      // Instagram — отдельный маршрут (другой API и правила окна ответа).
      const res = selected.channel === 'TELEGRAM'
        ? await fetch('/api/telegram/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contactId: selected.id, text: draft }),
          })
        : selected.channel === 'INSTAGRAM'
        ? await fetch('/api/instagram/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contactId: selected.id, text: draft }),
          })
        : await fetch('/api/whatsapp/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ whatsappAccountId: selected.whatsappAccountId, to: selected.waId, text: draft }),
          })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setError(json.details?.error?.message || tr(json.message || json.error) || t('inbox.sendFailed'))
        return
      }
      setDraft('')
      router.refresh()
    } catch {
      setError(t('inbox.networkError'))
    } finally {
      setSending(false)
    }
  }

  function handleQuickPick(pick: QuickReplyPick) {
    if (pick.kind === 'snippet') {
      setDraft(pick.body)
      setQuickOpen(false)
      return
    }
    // Шаблон вставляется в поле ввода (как заготовка), а не отправляется сразу — менеджер
    // сначала видит текст и сам нажимает "отправить". С переменными — сперва форма значений.
    if (extractTemplateVariables(pick.template.body).length === 0) {
      fillDraftFromTemplate(pick.template, [])
    } else {
      setPendingTemplate(pick.template)
      setQuickOpen(false)
    }
  }

  function fillDraftFromTemplate(template: TemplateT, variables: string[]) {
    const rendered = renderTemplateBody(template.body, variables)
    setDraft(rendered)
    setDraftTemplate({ template, variables, rendered })
    setPendingTemplate(null)
    setQuickOpen(false)
  }

  async function sendTemplateNow(template: TemplateT, variables: string[]) {
    if (!selected) return
    setTemplateSending(true)
    setError('')
    try {
      const res = await fetch('/api/whatsapp/send-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactId: selected.id, templateId: template.id, variables }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setError(tr(json.message || json.error) || t('quickReplies.sendFailed'))
        return
      }
      setPendingTemplate(null)
      setDraftTemplate(null)
      setDraft('')
      router.refresh()
    } catch {
      setError(t('inbox.networkError'))
    } finally {
      setTemplateSending(false)
    }
  }

  // Файл + подпись из поля ввода. Instagram подписи к вложениям не принимает — подпись уходит следом обычным сообщением.
  async function sendPendingFile() {
    if (!pendingFile || !selected) return
    const caption = draft.trim()
    const ok = await sendFile(pendingFile, false, selected.channel === 'INSTAGRAM' ? undefined : caption || undefined)
    if (!ok) return
    setPendingFile(null)
    if (caption && selected.channel === 'INSTAGRAM') await sendPlain()
    else if (caption) setDraft('')
  }

  async function sendFile(rawFile: File | Blob, isVoiceNote = false, caption?: string): Promise<boolean> {
    if (!selected) return false
    setSending(true)
    setError('')
    try {
      // Фото сжимаем в браузере: тело запроса к серверу ограничено, а телефонные снимки тяжелее.
      const file = !isVoiceNote && rawFile instanceof File ? await compressImage(rawFile) : rawFile
      if (file.size > MAX_UPLOAD_BYTES) {
        setError(t('inbox.fileTooBig'))
        return false
      }
      const form = new FormData()
      const filename = isVoiceNote ? `voice-message.${extFromMime(file.type)}` : (file as File).name
      let endpoint = '/api/whatsapp/send-media'
      if (selected.channel === 'WHATSAPP') {
        form.append('whatsappAccountId', selected.whatsappAccountId)
        form.append('to', selected.waId)
      } else {
        // Telegram и Instagram — свои маршруты (другие API); контакт указываем по id.
        endpoint = selected.channel === 'TELEGRAM' ? '/api/telegram/send-media' : '/api/instagram/send-media'
        form.append('contactId', selected.id)
      }
      form.append('file', file, filename)
      if (isVoiceNote) form.append('isVoiceNote', '1')
      if (caption) form.append('caption', caption.slice(0, 1024))
      const res = await fetch(endpoint, { method: 'POST', body: form })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setError(json.details?.error?.message || tr(json.message || json.error) || t('inbox.sendFileFailed'))
        return false
      }
      router.refresh()
      return true
    } catch {
      setError(t('inbox.networkError'))
      return false
    } finally {
      setSending(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function startRecording() {
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      recordedChunksRef.current = []
      cancelledRef.current = false
      recorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunksRef.current.push(e.data) }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        if (recordTimerRef.current) clearInterval(recordTimerRef.current)
        setRecording(false)
        if (cancelledRef.current || recordedChunksRef.current.length === 0) { setRecordSeconds(0); return }
        setEncoding(true)
        const rawBlob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        try {
          const mp3Blob = await blobToMp3(rawBlob)
          await sendFile(mp3Blob, true)
        } catch (err) {
          // Перекодирование в MP3 подвело (например, старый Safari) — не
          // теряем запись совсем, пробуем отправить как есть в родном
          // формате браузера. Настоящую причину логируем — из интерфейса её
          // не видно, но пригодится, если разбираться придётся ещё раз.
          console.error('Voice note: MP3 encode failed, sending raw recording instead:', err)
          try {
            await sendFile(rawBlob, true)
          } catch (err2) {
            console.error('Voice note: fallback send also failed:', err2)
            setError(t('inbox.voiceProcessFailed'))
          }
        } finally {
          setEncoding(false)
          setRecordSeconds(0)
        }
      }
      mediaRecorderRef.current = recorder
      recorder.start()
      setRecording(true)
      setRecordSeconds(0)
      recordTimerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000)
    } catch {
      setError(t('inbox.micDenied'))
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop()
  }

  function cancelRecording() {
    cancelledRef.current = true
    mediaRecorderRef.current?.stop()
  }

  async function toggleWorkingChat() {
    if (!selected?.dealId) return
    await fetch(`/api/deals/${selected.dealId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isWorkingChat: !selected.dealIsWorkingChat }),
    })
    closeChat()
    router.refresh()
  }

  // Строка списка чатов — общая для мобильной и десктопной раскладки
  // (структурно они разошлись: колонка папок слева теперь только на
  // десктопе, а тулбар над списком — горизонтальный на мобильном и
  // вертикальный в узкой 300px-колонке на десктопе), поэтому сама строка
  // вынесена в функцию, чтобы не держать одну и ту же разметку дважды.
  // compact — мобильная плотная строка (аватар-инициал + время, максимум
  // 2 строки, без статуса/тегов/ответственного — пользователь прислал
  // подробное ТЗ: "показать больше чатов на экране", "без лишней инфы").
  // Десктоп остаётся как был — там места достаточно, ничего не убирал.
  function renderContactRow(c: (typeof visibleContacts)[number], compact: boolean) {
    const lastMsg = c.messages.at(-1)
    const preview = MEDIA_TYPES.has(lastMsg?.type ?? '') ? `📎 ${t('inbox.attachment')}` : lastMsg?.body || '—'

    if (compact) {
      return (
        <div
          key={c.id}
          role="button"
          tabIndex={0}
          onClick={() => openChat(c.id)}
          onKeyDown={(e) => e.key === 'Enter' && openChat(c.id)}
          className={`group relative flex w-full cursor-pointer items-center gap-3 border-b border-border px-3 py-2.5 text-left transition active:bg-muted ${selected?.id === c.id ? 'bg-primary/10' : ''}`}
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-bold text-primary">
            {contactLabel(c).replace(/^[+@]/, '').trim().slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {c.pinned && <Pin className="size-3 shrink-0 fill-primary text-primary" />}
              <span className="min-w-0 flex-1 truncate font-semibold">{contactLabel(c)}</span>
              {c.lastMessageAt && <span className="shrink-0 text-[11px] text-muted-foreground">{formatListTime(c.lastMessageAt, locale)}</span>}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{preview}</span>
              <button
                onClick={(e) => { e.stopPropagation(); setFolderPopoverFor(folderPopoverFor === c.id ? null : c.id) }}
                title={t('inbox.addToFolder')}
                className="shrink-0 text-muted-foreground/60"
              >
                <FolderPlus className="size-3.5" />
              </button>
            </div>
          </div>

          {folderPopoverFor === c.id && (
            <FolderPopover
              contactId={c.id}
              folders={folders}
              onToggle={toggleContactInFolder}
              onCreate={async (name) => { const f = await createFolder(name); if (f) await toggleContactInFolder(f.id, c.id, true) }}
              onClose={() => setFolderPopoverFor(null)}
            />
          )}
        </div>
      )
    }

    return (
      <div
        key={c.id}
        role="button"
        tabIndex={0}
        onClick={() => openChat(c.id)}
        onKeyDown={(e) => e.key === 'Enter' && openChat(c.id)}
        className={`group relative flex w-full cursor-pointer flex-col gap-1 border-b border-border px-4 py-3 text-left transition ${selected?.id === c.id ? 'bg-primary/10' : 'hover:bg-muted'}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1 font-semibold">
            {c.pinned && <Pin className="size-3 shrink-0 fill-primary text-primary" />}
            <span className="truncate">{contactLabel(c)}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <span className="hidden text-[11px] text-muted-foreground group-hover:inline">{c.companyName}</span>
            <button
              onClick={(e) => { e.stopPropagation(); togglePin(c.id, !c.pinned) }}
              title={c.pinned ? t('inbox.unpin') : t('inbox.pin')}
              className={`grid size-6 shrink-0 place-items-center rounded-full transition hover:bg-background md:group-hover:grid ${c.pinned ? 'text-primary' : 'text-muted-foreground md:hidden'}`}
            >
              <Pin className={`size-3.5 ${c.pinned ? 'fill-primary' : ''}`} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setFolderPopoverFor(folderPopoverFor === c.id ? null : c.id) }}
              title={t('inbox.addToFolder')}
              className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-background md:hidden md:group-hover:grid"
            >
              <FolderPlus className="size-3.5" />
            </button>
          </span>
        </div>
        <p className="truncate text-xs text-muted-foreground">{preview}</p>
        {(c.chatStatus || c.assigneeName) && (
          <div className="flex items-center gap-1.5">
            {c.chatStatus && <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{STATUS_LABELS[c.chatStatus] ?? c.chatStatus}</span>}
            {isAdmin && c.assigneeName && <span className="truncate text-[10px] text-muted-foreground">· {c.assigneeName}</span>}
          </div>
        )}
        {c.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {c.tags.map((t) => <span key={t.id} className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-white" style={{ backgroundColor: t.color }}>{t.name}</span>)}
          </div>
        )}

        {folderPopoverFor === c.id && (
          <FolderPopover
            contactId={c.id}
            folders={folders}
            onToggle={toggleContactInFolder}
            onCreate={async (name) => { const f = await createFolder(name); if (f) await toggleContactInFolder(f.id, c.id, true) }}
            onClose={() => setFolderPopoverFor(null)}
          />
        )}
      </div>
    )
  }

  // Сама переписка (шапка + лента + композер) — тоже общая функция: на
  // мобильном она под кнопкой "назад" в одной колонке со списком, на
  // десктопе — отдельная колонка, но контент один и тот же.
  function renderConversation() {
    if (!selected) return <div className="grid flex-1 place-items-center text-muted-foreground">{t('inbox.selectChat')}</div>
    return (
      <>
        {/* На телефоне это шапка полноэкранного оверлея (см. fixed inset-0
            выше) — добавляем отступ под вырез/Dynamic Island. На md+ (там
            оверлея нет, обычная ячейка карточки) отступ не нужен, поэтому
            just max(0, safe-area) — на десктопе safe-area-inset-top всегда 0. */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4" style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
          <div className="flex min-w-0 items-center gap-2">
            <button onClick={closeChat} title={t('inbox.toList')} className="-ml-1.5 grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted lg:hidden">
              <ArrowLeft className="size-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate font-semibold">{contactLabel(selected)}</p>
              <p className="truncate text-xs text-muted-foreground">{selected.channel === 'INSTAGRAM' ? `Instagram${selected.username ? ` @${selected.username}` : ''}` : selected.channel === 'TELEGRAM' ? `Telegram${selected.username ? ` @${selected.username}` : ''}` : `+${selected.waId}`} · {selected.companyName} · <span className="font-mono">{selected.code}</span></p>
            </div>
          </div>
          {/* Десктоп — как и раньше, три отдельные кнопки. На мобильном
              (узкая шапка) — прячутся под "⋮", чтобы не захламлять экран
              рядом с именем контакта. */}
          <div className="hidden gap-2 lg:flex">
            <button
              onClick={() => setContactCardOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold transition hover:bg-muted"
            >
              <User className="size-3.5" />
              {t('inbox.contact')}
            </button>
            <button
              onClick={() => setCardOpen(true)}
              disabled={!selected.dealId}
              className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold transition hover:bg-muted disabled:opacity-40"
            >
              <IdCard className="size-3.5" />
              {t('inbox.deal')}
            </button>
            <button
              onClick={() => setAddingNote((v) => !v)}
              disabled={!selected.dealId}
              title={t('inbox.noteHint')}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${addingNote ? 'border-amber-300 bg-amber-100 text-amber-700' : 'border-border hover:bg-muted'}`}
            >
              <StickyNote className="size-3.5" />
              {t('inbox.note')}
            </button>
            <button
              onClick={() => setDocsOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold transition hover:bg-muted"
            >
              <FileSignature className="size-3.5" />
              {t('inbox.document')}
            </button>
            <button
              onClick={() => setPayOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold transition hover:bg-muted"
            >
              <Wallet className="size-3.5" />
              {t('inbox.payment')}
            </button>
            {selected.channel === 'WHATSAPP' && (
              <button
                onClick={() => setProductsOpen(true)}
                className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold transition hover:bg-muted"
              >
                <Package className="size-3.5" />
                {t('inbox.products')}
              </button>
            )}
          </div>
          <div className="relative shrink-0 lg:hidden">
            <button onClick={() => setMoreMenuOpen((v) => !v)} className="grid size-8 place-items-center rounded-full text-muted-foreground transition hover:bg-muted">
              <MoreVertical className="size-4" />
            </button>
            {moreMenuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMoreMenuOpen(false)} />
                <div className="absolute right-0 top-10 z-20 flex w-48 flex-col overflow-hidden rounded-2xl border border-border bg-card py-1.5 shadow-xl">
                  <button
                    onClick={() => { setContactCardOpen(true); setMoreMenuOpen(false) }}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium transition hover:bg-muted"
                  >
                    <User className="size-4 text-muted-foreground" />
                    {t('inbox.contact')}
                  </button>
                  <button
                    onClick={() => { setCardOpen(true); setMoreMenuOpen(false) }}
                    disabled={!selected.dealId}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium transition hover:bg-muted disabled:opacity-40"
                  >
                    <IdCard className="size-4 text-muted-foreground" />
                    {t('inbox.deal')}
                  </button>
                  <button
                    onClick={() => { setAddingNote((v) => !v); setMoreMenuOpen(false) }}
                    disabled={!selected.dealId}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium transition hover:bg-muted disabled:opacity-40"
                  >
                    <StickyNote className="size-4 text-muted-foreground" />
                    {t('inbox.note')}
                  </button>
                  <button
                    onClick={() => { setDocsOpen(true); setMoreMenuOpen(false) }}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium transition hover:bg-muted"
                  >
                    <FileSignature className="size-4 text-muted-foreground" />
                    {t('inbox.document')}
                  </button>
                  <button
                    onClick={() => { setPayOpen(true); setMoreMenuOpen(false) }}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium transition hover:bg-muted"
                  >
                    <Wallet className="size-4 text-muted-foreground" />
                    {t('inbox.payment')}
                  </button>
                  {selected.channel === 'WHATSAPP' && (
                    <button
                      onClick={() => { setProductsOpen(true); setMoreMenuOpen(false) }}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium transition hover:bg-muted"
                    >
                      <Package className="size-4 text-muted-foreground" />
                      {t('inbox.products')}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        <div
          ref={listRef}
          onScroll={(e) => { const el = e.currentTarget; stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 200 }}
          className="flex-1 space-y-3 overflow-y-auto p-5"
        >
          {/* AI-продавец и AI-сводка закреплены вверху переписки (sticky) — видны при любой прокрутке, а не только
              в самом начале диалога. Сводка — по кнопке, сама запросы не тратит. */}
          <div className="sticky -top-5 z-10 -mx-5 -mt-5 space-y-2 bg-card/90 px-5 pb-2 pt-3 backdrop-blur-sm">
            <AiAgentBar contactId={selected.id} />
            {selected.messages.length > 0 && <AiSummaryBar contactId={selected.id} />}
          </div>
          {hasOlder && (
            <button onClick={loadOlder} disabled={loadingOlder} className="mx-auto block rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-muted-foreground transition hover:bg-muted disabled:opacity-60">
              {loadingOlder ? t('inbox.loadingOlder') : t('inbox.loadOlder')}
            </button>
          )}
          {timeline.length === 0 && <p className="text-sm text-muted-foreground">{t('inbox.noMessages')}</p>}
          {timeline.map((item) => {
            if (item.kind === 'note') {
              const n = item.note
              return (
                <div key={`note-${n.id}`} className="group mx-auto flex max-w-[85%] items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
                  <StickyNote className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-wrap break-words text-amber-900">{n.text}</p>
                    <p className="mt-1 text-[10px] text-amber-700/70">{(n.author ? n.author.name || n.author.email : t('inbox.system'))} · {new Date(n.createdAt).toLocaleString(INTL_LOCALE[locale])} · {t('inbox.teamOnly')}</p>
                  </div>
                  <button onClick={() => removeNote(n.id)} className="block shrink-0 rounded-full p-1 text-amber-700/60 transition hover:bg-amber-100 md:hidden md:group-hover:block">
                    <X className="size-3.5" />
                  </button>
                </div>
              )
            }
            const m = item.message
            return (
              <div key={m.id} className={`group flex items-end gap-1.5 ${m.direction === 'OUTBOUND' ? 'justify-end' : ''}`}>
                {m.direction === 'OUTBOUND' && (
                  <button onClick={() => setForwardMessage(m)} title={t('inbox.forward')} className="mb-1 block shrink-0 rounded-full p-1.5 text-muted-foreground transition hover:bg-muted md:hidden md:group-hover:block">
                    <Forward className="size-3.5" />
                  </button>
                )}
                {/* break-words обязателен: длинные "слова" без пробелов
                    (ссылки, ID из текста ошибок Meta) не переносились сами
                    по себе и вылезали за экран на телефоне, ломая всю
                    адаптацию — реальный баг с реального устройства
                    пользователя, не в коде было видно. */}
                <div className={`max-w-[75%] overflow-hidden break-words rounded-2xl px-3 py-2 text-sm ${m.status === 'failed' ? 'rounded-tr-sm border border-red-200 bg-red-50' : m.direction === 'OUTBOUND' ? 'rounded-tr-sm bg-primary/15' : 'rounded-tl-sm bg-muted'}`}>
                  {m.direction === 'OUTBOUND' && m.senderName && (
                    <p className="mb-0.5 text-[10px] font-semibold text-primary">{m.senderName}</p>
                  )}
                  {m.replyTo && (
                    <div className="mb-1.5 flex items-center gap-2 rounded-lg border-l-2 border-primary/60 bg-background/60 px-2 py-1">
                      {m.replyTo.type === 'image' && <img src={`/api/media/${m.replyTo.id}`} alt="" className="size-9 shrink-0 rounded object-cover" />}
                      <span className="min-w-0 text-[11px] leading-tight text-muted-foreground">
                        <span className="block font-semibold">{m.replyTo.direction === 'OUTBOUND' ? tr("Ответ на ваше сообщение") : tr("Ответ на сообщение клиента")}</span>
                        <span className="line-clamp-2">{m.replyTo.body || (m.replyTo.type === 'image' ? tr("Фото") : m.replyTo.type === 'video' ? tr("Видео") : m.replyTo.type === 'document' ? tr("Файл") : '…')}</span>
                      </span>
                    </div>
                  )}
                  {MEDIA_TYPES.has(m.type) && <MediaBubble m={m} t={t} />}
                  {m.type === 'audio' && !m.id.startsWith('tmp') && <VoiceTranscript messageId={m.id} transcript={m.transcript} />}
                  {m.body && <p className={`whitespace-pre-wrap break-words ${MEDIA_TYPES.has(m.type) ? 'mt-1.5' : ''}`}>{m.body}</p>}
                  <p className="mt-1 text-[10px] text-muted-foreground">{new Date(m.createdAt).toLocaleString(INTL_LOCALE[locale])}{m.status ? ` · ${m.status}` : ''}</p>
                  {m.status === 'failed' && m.error && <p className="mt-1 break-words text-[11px] font-medium text-red-600">⚠ {tr(m.error)}</p>}
                </div>
                {m.direction === 'INBOUND' && (
                  <button onClick={() => setForwardMessage(m)} title={t('inbox.forward')} className="mb-1 block shrink-0 rounded-full p-1.5 text-muted-foreground transition hover:bg-muted md:hidden md:group-hover:block">
                    <Forward className="size-3.5" />
                  </button>
                )}
              </div>
            )
          })}
        </div>
        {/* paddingBottom с safe-area — на телефоне это низ полноэкранного
            оверлея чата, где раньше сидела нижняя навигация с её собственным
            отступом под домашнюю полоску iPhone; теперь эту роль здесь
            выполняет композер. */}
        <div className="relative border-t border-border p-4" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
          {quickOpen && !pendingTemplate && (
            <QuickRepliesPicker query={draft.startsWith('/') ? draft.slice(1) : ''} onPick={handleQuickPick} onClose={closeQuick} templatesOnly={waWindowClosed} />
          )}
          {pendingTemplate && (
            <div className="absolute bottom-full left-0 right-0 z-30 mb-2">
              <TemplateVariablesForm
                template={pendingTemplate}
                contact={{ name: selected?.name, waId: selected?.waId, companyName: selected?.companyName }}
                sending={templateSending}
                submitLabel={t('quickReplies.insert')}
                onSend={(vars) => fillDraftFromTemplate(pendingTemplate, vars)}
                onCancel={() => { setPendingTemplate(null); setDraftTemplate(null); setDraft('') }}
              />
            </div>
          )}
          {error && <p className="mb-2 text-xs text-red-600">{error}</p>}
          {draftTemplate && (
            <div className="mb-2 flex items-start justify-between gap-2 rounded-xl bg-primary/10 p-2.5 text-xs text-primary">
              <span>{t('inbox.templateChip', { name: draftTemplate.template.displayName || draftTemplate.template.name })}</span>
              <button onClick={() => setDraftTemplate(null)} className="shrink-0 font-semibold underline">{t('inbox.templateDetach')}</button>
            </div>
          )}
          {addingNote ? (
            <div className="flex items-end gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2">
              <StickyNote className="mb-2.5 ml-1 size-4 shrink-0 text-amber-600" />
              <textarea
                autoFocus
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addNote() } }}
                placeholder={t('inbox.notePlaceholder')}
                rows={2}
                className="max-h-24 flex-1 resize-none bg-transparent text-sm text-amber-900 outline-none placeholder:text-amber-700/50"
              />
              <button onClick={() => { setAddingNote(false); setNoteText('') }} className="grid size-8 shrink-0 place-items-center rounded-full text-amber-700 transition hover:bg-amber-100">
                <X className="size-4" />
              </button>
              <button onClick={addNote} disabled={savingNote || !noteText.trim()} className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-500 text-white transition hover:bg-amber-600 disabled:opacity-50">
                <Send className="size-3.5" />
              </button>
            </div>
          ) : recording ? (
            <div className="flex h-11 items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4">
              <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-red-500" />
              <span className="flex-1 text-sm font-medium text-red-700">{t('inbox.recording')} {String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:{String(recordSeconds % 60).padStart(2, '0')}</span>
              <button onClick={cancelRecording} title={t('inbox.cancel')} className="grid size-8 shrink-0 place-items-center rounded-full text-red-600 transition hover:bg-red-100">
                <Trash2 className="size-4" />
              </button>
              <button onClick={stopRecording} title={t('inbox.send')} className="grid size-8 shrink-0 place-items-center rounded-full bg-red-600 text-white transition hover:bg-red-700">
                <Send className="size-3.5" />
              </button>
            </div>
          ) : encoding ? (
            <div className="flex h-11 items-center gap-2 rounded-xl border border-border bg-muted px-4 text-sm text-muted-foreground">{t('inbox.encoding')}</div>
          ) : (
            <div>
            {pendingFile && (
              <div className="mb-2 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-2">
                {pendingPreview ? <img src={pendingPreview} alt="" className="size-12 shrink-0 rounded-lg object-cover" /> : <Paperclip className="size-5 shrink-0 text-primary" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{pendingFile.name}</p>
                  <p className="text-xs text-muted-foreground">{tr("Напишите подпись в поле ниже (название, цена) и нажмите «Отправить»")}</p>
                </div>
                <button onClick={() => setPendingFile(null)} disabled={sending} aria-label={tr("Убрать файл")} title={tr("Убрать файл")} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
              </div>
            )}
            <div className="flex gap-2">
              {/* Файлы — во всех каналах; голосовые — WhatsApp и Telegram (Instagram не принимает mp3); шаблоны — только WhatsApp */}
              <input ref={fileInputRef} type="file" accept={selected.channel === 'INSTAGRAM' ? 'image/jpeg,image/png,image/heic,video/mp4,video/quicktime,video/webm,audio/aac,audio/mp4,audio/x-m4a,audio/wav,application/pdf' : undefined} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPendingFile(f); e.target.value = '' }} />
              <button onClick={() => fileInputRef.current?.click()} disabled={sending} title={t('inbox.attachFile')} className="grid size-11 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted disabled:opacity-50">
                <Paperclip className="size-4" />
              </button>
              {(selected.channel === 'WHATSAPP' || selected.channel === 'TELEGRAM') && (
              <button onClick={startRecording} disabled={sending} title={t('inbox.recordVoice')} className="grid size-11 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted disabled:opacity-50">
                <Mic className="size-4" />
              </button>
              )}
              {selected.channel === 'WHATSAPP' && (
              <button data-quick-toggle onClick={() => setQuickOpen((v) => !v)} disabled={sending} title={t('quickReplies.button')} className={`grid size-11 shrink-0 place-items-center rounded-xl border transition disabled:opacity-50 ${quickOpen ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:bg-muted'}`}>
                <SquareSlash className="size-4" />
              </button>
              )}
              <AiDraftButton contactId={selected.id} disabled={sending} onDraft={(text) => { setDraft(text); setDraftTemplate(null); setQuickOpen(false) }} onError={setError} />
              <textarea
                value={draft}
                rows={Math.min(6, Math.max(1, draft.split('\n').length))}
                onChange={(e) => {
                  setDraft(e.target.value)
                  setQuickOpen(e.target.value.startsWith('/'))
                  // Текст шаблона изменили — дальше это уже обычное сообщение, не шаблон.
                  if (draftTemplate && e.target.value !== draftTemplate.rendered) setDraftTemplate(null)
                }}
                onKeyDown={(e) => {
                  // Enter — отправить, Shift+Enter — новая строка. Не реагируем на ввод через IME
                  // (композиция) и на удержание клавиши (иначе одно долгое нажатие слало бы много раз).
                  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
                  e.preventDefault()
                  if (!e.repeat && !quickOpen) send()
                }}
                placeholder={pendingFile ? tr("Подпись к файлу (необязательно)") : t('inbox.writeMessage')}
                className="min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-border bg-background px-4 py-3 text-sm leading-5 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
              <button onClick={send} disabled={sending || templateSending || (!draft.trim() && !pendingFile)} aria-label={t('inbox.sendLabel')} title={t('inbox.sendLabel')} className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition active:scale-[0.95] disabled:opacity-50">
                <Send className="size-4" />
              </button>
            </div>
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {selected.channel === 'WHATSAPP' ? (
              <p title={t('inbox.windowHint')} className={`flex min-w-0 flex-1 items-center gap-1 text-[11px] ${waWindowClosed ? 'font-semibold text-amber-700' : 'text-muted-foreground'}`}>
                <Info className="size-3 shrink-0" />
                <span className="truncate">{!historyReady ? '' : neverWrote ? t('inbox.neverWrote') : waWindowClosed ? t('inbox.windowClosed') : t('inbox.windowOpen', { time: waTimeLeft })}</span>
                {waWindowClosed && <button data-quick-toggle onClick={() => setQuickOpen(true)} className="shrink-0 underline">{t('inbox.pickTemplate')}</button>}
              </p>
            ) : (
              <p title={t('inbox.windowHint')} className="flex min-w-0 flex-1 items-center gap-1 text-[11px] text-muted-foreground">
                <Info className="size-3 shrink-0" />
                <span className="truncate">{selected.channel === 'INSTAGRAM' ? t('inbox.windowHintInstagram') : t('inbox.windowHintTelegram')}</span>
              </p>
            )}
            <button
              onClick={toggleWorkingChat}
              disabled={!selected.dealId}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${selected.dealIsWorkingChat ? 'border-primary bg-primary/15 text-primary' : 'border-border hover:bg-muted'}`}
            >
              <Briefcase className="size-3.5" />
              {selected.dealIsWorkingChat ? t('inbox.removeFromWorking') : t('inbox.markAsWorking')}
            </button>
          </div>
        </div>
      </>
    )
  }

  // Тулбар над списком (вкладки Клиенты/Рабочие + поиск + фильтры) — на
  // мобильном горизонтальный со свободным переносом, на десктопе (в узкой
  // 300px-колонке рядом с рельсом папок) — вертикальный, каждый контрол на всю
  // ширину колонки.
  function renderListToolbar(stacked: boolean) {
    return (
      <div className={stacked ? 'flex flex-col gap-2' : 'mb-2 flex flex-wrap items-center gap-2'}>
        <div className={stacked ? 'flex flex-col gap-2' : 'flex w-full flex-wrap items-center gap-2 sm:w-auto'}>
          <div className={stacked ? 'relative' : 'relative w-full sm:w-auto'}>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('inbox.searchPlaceholder')}
              className={`h-9 rounded-full border border-border bg-card pl-8 pr-3 text-xs outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30 ${stacked ? 'w-full' : 'w-full sm:w-56'}`}
            />
          </div>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'recent' | 'name')} className={`h-9 rounded-full border border-border bg-card px-3 text-xs outline-none focus:border-primary ${stacked ? 'w-full' : ''}`}>
            <option value="recent">{t('inbox.sortRecent')}</option>
            <option value="name">{t('inbox.sortName')}</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`h-9 rounded-full border border-border bg-card px-3 text-xs outline-none focus:border-primary ${stacked ? 'w-full' : ''}`}>
            <option value="">{t('inbox.anyStatus')}</option>
            {Object.entries(STATUS_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          {isAdmin && teamMembers.length > 0 && (
            <select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className={`h-9 rounded-full border border-border bg-card px-3 text-xs outline-none focus:border-primary ${stacked ? 'w-full' : ''}`}>
              <option value="">{t('inbox.anyAssignee')}</option>
              {teamMembers.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
            </select>
          )}
        </div>
      </div>
    )
  }

  if (allContacts.length === 0) {
    return <div className="grid h-[60vh] place-items-center rounded-[28px] border border-border bg-card text-center text-muted-foreground lg:h-full lg:flex-1 lg:rounded-none lg:border-0">
      <div>
        <p className="font-display text-lg font-semibold text-foreground">{t('inbox.emptyTitle')}</p>
        <p className="mt-2 text-sm">{t('inbox.emptyDesc')}</p>
      </div>
    </div>
  }

  // Прокрутка списка к концу: дорисовать следующие строки, а когда нарисовано всё — догрузить следующую порцию с сервера.
  function onListScroll(e: UIEvent<HTMLElement>) {
    const el = e.currentTarget
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 600) return
    if (renderCount < visibleContacts.length) setRenderCount((n) => Math.min(n + RENDER_STEP, visibleContacts.length))
    else if (hasMoreChats) loadMoreChats()
  }

  // Конец списка: кнопка «Загрузить ещё» и «ничего не найдено». следующих строк при прокрутке, кнопка «Загрузить ещё» и «ничего не найдено».
  function renderListTail() {
    const moreToRender = renderCount < visibleContacts.length
    return (
      <>
        {visibleContacts.length === 0 && !hasMoreChats && !searchPending && <p className="p-4 text-sm text-muted-foreground">{t('inbox.nothingFound')}</p>}
        {(moreToRender || hasMoreChats) && (
          <div
            className="p-3 text-center"
          >
            {!moreToRender && hasMoreChats && (
              <button onClick={loadMoreChats} disabled={loadingMore} className="rounded-full border border-border px-4 py-1.5 text-xs font-semibold text-muted-foreground transition hover:bg-muted disabled:opacity-60">
                {loadingMore ? t('inbox.loadingOlder') : t('inbox.loadMoreChats')}
              </button>
            )}
          </div>
        )}
      </>
    )
  }

  return (
    <>
      {/* ============ Мобильный/планшетный вид (<lg) — без изменений ============ */}
      {layout !== 'desktop' && (
      <div className="min-w-0 lg:hidden">
        {renderListToolbar(false)}

        {/* Клиенты/Рабочие чаты — теперь обычные пункты в этом же ряду
            папок, а не отдельный переключатель над ним (пользователь
            попросил объединить). Ряд — горизонтальная карусель (flex-nowrap
            + overflow-x-auto + shrink-0 на кнопках), а не перенос на вторую
            строку: пользователь прислал скриншот, где "Продажа 1"/"+"
            съезжали вниз — так же, как папки в Телеграме, скроллится вбок. */}
        <div className="scrollbar-hide mb-2 flex flex-nowrap items-center gap-1.5 overflow-x-auto">
          {([['all', t('inbox.allChats')], ['waiting', `${tr('Ждут ответа')}${waitingCount ? ` (${waitingCount})` : ''}`], ['action', `${tr('Нужно действие')}${actionCount ? ` (${actionCount})` : ''}`], ['clients', t('inbox.clients')], ['working', `${t('inbox.working')}${workingCount ? ` (${workingCount})` : ''}`]] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => { setView(key); closeChat() }}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${view === key ? 'bg-ink text-ink-foreground' : 'border border-border text-muted-foreground hover:text-foreground'}`}
            >
              {label}
            </button>
          ))}
          {folders.map((f) => (
            <button
              key={f.id}
              onClick={() => { setView(f.id); closeChat() }}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${view === f.id ? 'bg-ink text-ink-foreground' : 'border border-border text-muted-foreground hover:text-foreground'}`}
            >
              {f.name} {f.contactIds.length > 0 && <span className="opacity-60">{f.contactIds.length}</span>}
            </button>
          ))}
          <button onClick={() => setManageFoldersOpen(true)} title={t('inbox.chatFolders')} className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted">
            <Plus className="size-3.5" />
          </button>
        </div>

        {/* Список ИЛИ переписка, никогда оба сразу (иначе фикс. 300px-колонка
            съедала весь узкий экран). selectedId (теперь из URL, ?chat=id —
            см. openChat/closeChat выше) решает, что показать; на md+ (до lg)
            всегда видно оба. Высота списка — calc(100dvh - шапка_и_фильтры):
            проценты (70vh) оставляли чат обрезанным ниже сгиба. */}
        {/* На телефоне (<md) список — не карточка с рамкой/скруглением, а
            просто часть страницы, как в мессенджере (пользователь прямо
            попросил убрать "этот див"). На планшете (md+, оба панели видно
            одновременно) карточка остаётся — там это по-прежнему читается
            как единый виджет, а не как список на весь экран. */}
        <div className="grid h-[calc(100dvh-420px)] min-h-[400px] grid-cols-1 overflow-hidden md:h-[calc(100dvh-300px)] md:rounded-[28px] md:border md:border-border md:bg-card md:grid-cols-[280px_1fr]">
          <aside onScroll={onListScroll} className={`overflow-y-auto border-border md:block md:border-r ${selectedId ? 'hidden' : 'block'}`}>
            {visibleContacts.slice(0, renderCount).map((c) => renderContactRow(c, true))}
            {renderListTail()}
          </aside>
          {/* На телефоне (<md) открытый чат — НЕ ячейка этой карточки, а
              полноэкранный оверлей (fixed inset-0) поверх вообще всего,
              включая нижнюю навигацию — пользователь прислал детальное ТЗ:
              "конкретный чат должен занимать 100% ширины и высоты экрана".
              Это заодно снимает саму проблему пересчёта высоты карточки под
              видимость нижней панели — оверлею её высота попросту не важна,
              он всегда 100dvh. На md+ (планшет/десктоп) — как и раньше,
              обычная ячейка рядом со списком, без оверлея. */}
          <div className={`min-h-0 min-w-0 flex-col bg-card md:static md:z-auto md:flex ${selectedId ? 'fixed inset-0 z-40 flex' : 'hidden'}`}>
            {renderConversation()}
          </div>
        </div>
      </div>

      )}

      {/* ============ Десктоп (lg+) — во весь экран под хедером:
          рельс папок | список чатов | переписка. Ни карточки, ни отступов —
          окно диалога начинается сразу под общей шапкой и тянется до низа
          экрана, ровно как просил пользователь ("как мессенджер"). ============ */}
      {layout !== 'mobile' && (
      <div className="hidden lg:flex lg:h-full lg:min-w-0 lg:flex-1">
        <nav className="flex w-[68px] shrink-0 flex-col border-r border-border">
          <div className="flex flex-1 flex-col items-center gap-1 overflow-y-auto px-1.5 py-3">
            {/* Клиенты/Рабочие чаты — теперь пункты этого же рельса, а не
                отдельный переключатель над списком (пользователь попросил
                объединить их с папками). */}
            {([['all', t('inbox.allChats'), Inbox], ['waiting', `${tr('Ждут ответа')}${waitingCount ? ` (${waitingCount})` : ''}`, Clock], ['action', `${tr('Нужно действие')}${actionCount ? ` (${actionCount})` : ''}`, AlertCircle], ['clients', t('inbox.clients'), User], ['working', `${t('inbox.working')}${workingCount ? ` (${workingCount})` : ''}`, Briefcase]] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                onClick={() => { setView(key); closeChat() }}
                title={label}
                className={`flex w-full flex-col items-center gap-1 rounded-xl py-2 transition ${view === key ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
              >
                <span className="grid size-8 place-items-center rounded-full bg-muted"><Icon className="size-4" /></span>
                <span className="w-full truncate px-0.5 text-[9px] font-semibold leading-tight">{label}</span>
              </button>
            ))}
            {folders.length > 0 && <div className="my-1 h-px w-8 shrink-0 bg-border" />}
            {folders.map((f) => (
              <button
                key={f.id}
                onClick={() => { setView(f.id); closeChat() }}
                title={f.name}
                className={`flex w-full flex-col items-center gap-1 rounded-xl py-2 transition ${view === f.id ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
              >
                <span className="relative grid size-8 place-items-center rounded-full bg-muted text-xs font-bold">
                  {f.name.trim().slice(0, 1).toUpperCase() || '#'}
                  {f.contactIds.length > 0 && (
                    <span className="absolute -right-1 -top-1 grid min-w-[15px] place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                      {f.contactIds.length}
                    </span>
                  )}
                </span>
                <span className="w-full truncate px-0.5 text-[9px] font-semibold leading-tight">{f.name}</span>
              </button>
            ))}
          </div>
          <div className="shrink-0 border-t border-border px-1.5 py-2">
            <button
              onClick={() => setManageFoldersOpen(true)}
              title={t('inbox.manageFolders')}
              className="flex w-full flex-col items-center gap-1 rounded-xl py-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <span className="grid size-8 place-items-center rounded-full border border-dashed border-border"><Plus className="size-4" /></span>
              <span className="text-[9px] font-semibold">{t('inbox.folder')}</span>
            </button>
          </div>
        </nav>

        <aside className="flex w-[300px] shrink-0 flex-col overflow-hidden border-r border-border">
          <div className="shrink-0 p-3">{renderListToolbar(true)}</div>
          <div onScroll={onListScroll} className="flex-1 overflow-y-auto">
            {visibleContacts.slice(0, renderCount).map((c) => renderContactRow(c, false))}
            {renderListTail()}
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {renderConversation()}
        </div>
      </div>
      )}

      {payOpen && selected && <PaymentsModal contactId={selected.id} onClose={() => setPayOpen(false)} />}
      {productsOpen && selected && <SendProductsModal contactId={selected.id} onClose={() => setProductsOpen(false)} onSent={() => router.refresh()} />}
      {docsOpen && selected && (
        <DocumentsModal contactId={selected.id} contactName={selected.name ?? ''} onClose={() => setDocsOpen(false)} onInsert={(text) => setDraft(text)} />
      )}
      {cardOpen && selected?.dealId && (
        <DealEditor dealId={selected.dealId} canDelete={isAdmin} onClose={() => setCardOpen(false)} onChanged={() => router.refresh()} />
      )}

      {contactCardOpen && selected && (
        <ContactEditor contactId={selected.id} onClose={() => setContactCardOpen(false)} />
      )}

      {forwardMessage && (
        <ForwardModal
          message={forwardMessage}
          allContacts={allContacts}
          onClose={() => setForwardMessage(null)}
          onDone={() => { setForwardMessage(null); router.refresh() }}
        />
      )}

      {manageFoldersOpen && (
        <ManageFoldersModal
          folders={folders}
          onCreate={createFolder}
          onRename={renameFolder}
          onDelete={deleteFolder}
          onClose={() => setManageFoldersOpen(false)}
        />
      )}
    </>
  )
}

function ForwardModal({ message, allContacts, onClose, onDone }: {
  message: Message
  allContacts: (Contact & { companyName: string })[]
  onClose: () => void
  onDone: () => void
}) {
  const { t, tr } = useLocale()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState('')

  function toggle(id: string) {
    setSelected((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next })
  }

  async function submit() {
    if (selected.size === 0) return
    setSending(true)
    setResult('')
    try {
      const res = await fetch(`/api/messages/${message.id}/forward`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactIds: Array.from(selected) }),
      })
      const json = await res.json()
      if (!res.ok) { setResult(tr(json.message || json.error) || t('inbox.forwardFailed')); return }
      setResult(t('inbox.forwardResult', { sent: json.sent, failed: json.failed }))
      setTimeout(onDone, 800)
    } catch {
      setResult(t('inbox.networkError'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[80vh] w-full max-w-sm overflow-y-auto rounded-[28px] border border-border bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold">{t('inbox.forwardMessage')}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
        </div>
        <div className="mb-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground">{MEDIA_TYPES.has(message.type) ? `📎 ${t('inbox.attachment')}` : message.body}</div>
        <p className="mb-2 text-xs text-muted-foreground">{t('inbox.forwardTo')}</p>
        <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
          {allContacts.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
              <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
              {contactLabel(c)}
            </label>
          ))}
        </div>
        {result && <p className="mt-3 text-xs text-primary">{result}</p>}
        <button onClick={submit} disabled={sending || selected.size === 0} className="mt-4 h-10 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50">
          {sending ? t('inbox.forwarding') : t('inbox.forwardCount', { count: selected.size })}
        </button>
      </div>
    </div>
  )
}

// Небольшой поповер у чата — отметить, в каких папках он лежит (мультивыбор,
// как в Телеграм — чат может быть сразу в нескольких папках). Плюс быстрое
// создание новой папки прямо отсюда.
function FolderPopover({ contactId, folders, onToggle, onCreate, onClose }: {
  contactId: string
  folders: Folder[]
  onToggle: (folderId: string, contactId: string, inFolder: boolean) => void
  onCreate: (name: string) => void
  onClose: () => void
}) {
  const { t, tr } = useLocale()
  const [newName, setNewName] = useState('')
  return (
    <div className="absolute right-3 top-10 z-20 w-56 rounded-2xl border border-border bg-card p-3 shadow-xl" onClick={(e) => e.stopPropagation()}>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold text-muted-foreground">{t('inbox.folders')}</p>
        <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="grid size-5 place-items-center rounded-full hover:bg-muted"><X className="size-3" /></button>
      </div>
      <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
        {folders.length === 0 && <p className="text-xs text-muted-foreground">{t('inbox.noFoldersYet')}</p>}
        {folders.map((f) => {
          const inFolder = f.contactIds.includes(contactId)
          return (
            <label key={f.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs hover:bg-muted">
              <input type="checkbox" checked={inFolder} onChange={() => onToggle(f.id, contactId, !inFolder)} />
              {f.name}
            </label>
          )
        })}
      </div>
      <div className="mt-2 flex gap-1 border-t border-border pt-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && newName.trim()) { onCreate(newName); setNewName('') } }}
          placeholder={t('inbox.newFolderPlaceholder')}
          className="h-8 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary"
        />
        <button
          onClick={() => { if (newName.trim()) { onCreate(newName); setNewName('') } }}
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-foreground transition hover:bg-border"
        >
          <Plus className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

// Управление папками целиком — переименовать/удалить существующие, создать новую.
function ManageFoldersModal({ folders, onCreate, onRename, onDelete, onClose }: {
  folders: Folder[]
  onCreate: (name: string) => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
  onClose: () => void
}) {
  const { t, tr } = useLocale()
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-[28px] border border-border bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold">{t('inbox.chatFolders')}</h3>
          <EscapeClose onClose={onClose} /><button onClick={onClose} aria-label={tr("Закрыть")} className="grid size-8 place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
        </div>
        <div className="flex flex-col gap-1.5">
          {folders.map((f) => (
            <div key={f.id} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2">
              <FolderIcon className="size-3.5 shrink-0 text-muted-foreground" />
              {editingId === f.id ? (
                <input
                  autoFocus
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { onRename(f.id, editingName); setEditingId(null) } }}
                  onBlur={() => { onRename(f.id, editingName); setEditingId(null) }}
                  className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-primary"
                />
              ) : (
                <span className="flex-1 truncate text-sm">{f.name}</span>
              )}
              <button onClick={() => { setEditingId(f.id); setEditingName(f.name) }} className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted">
                <Pencil className="size-3.5" />
              </button>
              <button onClick={() => onDelete(f.id)} className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-red-50 hover:text-red-600">
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
          {folders.length === 0 && <p className="text-sm text-muted-foreground">{t('inbox.noFoldersAtAll')}</p>}
        </div>
        <div className="mt-3 flex gap-2 border-t border-border pt-3">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && newName.trim()) { onCreate(newName); setNewName('') } }}
            placeholder={t('inbox.newFolderNamePlaceholder')}
            className="h-10 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
          <button
            onClick={() => { if (newName.trim()) { onCreate(newName); setNewName('') } }}
            className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition active:scale-[0.95]"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
