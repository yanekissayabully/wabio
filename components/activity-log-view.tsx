'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, History } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Entry = {
  id: string
  actorName: string
  actorUserId?: string | null
  companyId?: string | null
  companyName?: string | null
  model: string
  action: string
  recordId: string | null
  before: unknown
  after: unknown
  createdAt: string
}

// Человекочитаемые названия моделей — специально не тащим все ~25 через
// общий словарь t(): для этой единственной панели проще и легче держать
// перевод рядом с местом использования, чем раздувать lib/i18n/translations.ts
// ключами, которые больше нигде не нужны.
const MODEL_LABELS: Record<string, { ru: string; kk: string }> = {
  Contact: { ru: 'Контакт', kk: 'Контакт' },
  Deal: { ru: 'Сделка', kk: 'Мәміле' },
  Task: { ru: 'Задача', kk: 'Тапсырма' },
  Tag: { ru: 'Тег', kk: 'Тег' },
  Template: { ru: 'Шаблон сообщения', kk: 'Хабарлама үлгісі' },
  Automation: { ru: 'Автоматизация', kk: 'Автоматтандыру' },
  Flow: { ru: 'Бот-цепочка', kk: 'Бот-тізбек' },
  User: { ru: 'Участник команды', kk: 'Команда қатысушысы' },
  Invite: { ru: 'Приглашение', kk: 'Шақыру' },
  ChatFolder: { ru: 'Папка чатов', kk: 'Чат папкасы' },
  ChatPin: { ru: 'Закреплённый чат', kk: 'Бекітілген чат' },
  DealNote: { ru: 'Заметка к сделке', kk: 'Мәміле ескертпесі' },
  DealCustomField: { ru: 'Доп. поле сделки', kk: 'Мәміленің қосымша өрісі' },
  ContactCustomField: { ru: 'Доп. поле контакта', kk: 'Контактінің қосымша өрісі' },
  DealFieldGroup: { ru: 'Группа полей сделки', kk: 'Мәміле өрістер тобы' },
  ContactFieldGroup: { ru: 'Группа полей контакта', kk: 'Контакт өрістер тобы' },
  PipelineStage: { ru: 'Этап воронки', kk: 'Воронка кезеңі' },
  DistributionRule: { ru: 'Правило распределения', kk: 'Бөлу ережесі' },
  WorkSchedule: { ru: 'Рабочий график', kk: 'Жұмыс кестесі' },
  WhatsAppAccount: { ru: 'Подключение WhatsApp', kk: 'WhatsApp қосылымы' },
  Company: { ru: 'Компания', kk: 'Компания' },
  PlatformUser: { ru: 'Сотрудник Wabio', kk: 'Wabio қызметкері' },
  PlatformInvite: { ru: 'Приглашение в команду Wabio', kk: 'Wabio командасына шақыру' },
  SupportThread: { ru: 'Обращение в поддержку', kk: 'Қолдауға өтініш' },
  SupportMessage: { ru: 'Сообщение поддержки', kk: 'Қолдау хабарламасы' },
  Pipeline: { ru: 'Воронка', kk: 'Воронка' },
  DealCustomValue: { ru: 'Значение поля сделки', kk: 'Мәміле өрісінің мәні' },
  ContactCustomValue: { ru: 'Значение поля контакта', kk: 'Контакт өрісінің мәні' },
  TaskChecklistItem: { ru: 'Пункт чек-листа', kk: 'Чек-тізім тармағы' },
  Snippet: { ru: 'Быстрый ответ', kk: 'Жылдам жауап' },
  Broadcast: { ru: 'Рассылка', kk: 'Тарату' },
  ChatFolderContact: { ru: 'Чат в папке', kk: 'Папкадағы чат' },
  DealTag: { ru: 'Тег сделки', kk: 'Мәміле тегі' },
  ContactTag: { ru: 'Тег контакта', kk: 'Контакт тегі' },
  CapiSettings: { ru: 'Настройки рекламы Meta', kk: 'Meta жарнама баптаулары' },
  InstagramAccount: { ru: 'Подключение Instagram', kk: 'Instagram қосылымы' },
  TelegramAccount: { ru: 'Подключение Telegram', kk: 'Telegram қосылымы' },
  TelegramBusinessConnection: { ru: 'Telegram для бизнеса', kk: 'Бизнеске арналған Telegram' },
  AiSettings: { ru: 'Настройки AI', kk: 'AI баптаулары' },
  AiAgent: { ru: 'Настройки AI-продавца', kk: 'AI-сатушы баптаулары' },
  CompanyRequisites: { ru: 'Реквизиты компании', kk: 'Компания деректемелері' },
  Document: { ru: 'Документ', kk: 'Құжат' },
  Payment: { ru: 'Оплата', kk: 'Төлем' },
  MiniApp: { ru: 'Приложение', kk: 'Қосымша' },
  MiniAppRecord: { ru: 'Запись в приложении', kk: 'Қосымшадағы жазба' },
  Product: { ru: 'Товар или услуга', kk: 'Тауар немесе қызмет' },
  DealItem: { ru: 'Позиция сделки', kk: 'Мәміле позициясы' },
  // Служебные записи: сейчас в журнал не пишутся (lib/activity-log.ts), но старые строки остались — подписываем по-человечески.
  AiUsage: { ru: 'Расход AI', kk: 'AI шығыны' },
  MiniAppJob: { ru: 'Сборка приложения AI', kk: 'AI қосымшасын құрастыру' },
  MiniAppVersion: { ru: 'Версия приложения', kk: 'Қосымша нұсқасы' },
  AutomationRun: { ru: 'Запуск автоматизации', kk: 'Автоматтандыруды іске қосу' },
  FlowRun: { ru: 'Запуск сценария', kk: 'Сценарийді іске қосу' },
  ConversationScore: { ru: 'AI-оценка диалога', kk: 'Диалогтың AI-бағасы' },
  ScoringInsight: { ru: 'AI-аналитика диалогов', kk: 'Диалогтардың AI-талдауы' },
  KaspiShop: { ru: 'Подключение Kaspi Магазина', kk: 'Kaspi Дүкенін қосу' },
  KaspiOrder: { ru: 'Заказ Kaspi', kk: 'Kaspi тапсырысы' },
  BroadcastRecipient: { ru: 'Получатель рассылки', kk: 'Тарату алушысы' },
  CapiEvent: { ru: 'Событие для рекламы Meta', kk: 'Meta жарнамасына оқиға' },
  WebhookEvent: { ru: 'Входящее событие канала', kk: 'Арнаның кіріс оқиғасы' },
  Message: { ru: 'Сообщение', kk: 'Хабарлама' },
  PushToken: { ru: 'Устройство для уведомлений', kk: 'Хабарландыру құрылғысы' },
  RateLimitHit: { ru: 'Ограничение частоты', kk: 'Жиілік шектеуі' },
}

const ACTION_LABELS: Record<string, { ru: string; kk: string }> = {
  create: { ru: 'создал(а)', kk: 'жасады' },
  update: { ru: 'изменил(а)', kk: 'өзгертті' },
  upsert: { ru: 'сохранил(а)', kk: 'сақтады' },
  delete: { ru: 'удалил(а)', kk: 'жойды' },
  createMany: { ru: 'создал(а) несколько', kk: 'бірнешеуін жасады' },
  updateMany: { ru: 'изменил(а) несколько', kk: 'бірнешеуін өзгертті' },
  deleteMany: { ru: 'удалил(а) несколько', kk: 'бірнешеуін жойды' },
}

// Английские подписи: имя модели словами (DealCustomField → «Deal custom field»), кроме случаев, где так непонятно.
const EN_MODEL: Record<string, string> = {
  User: 'Team member', Snippet: 'Quick reply', Flow: 'Bot flow', MiniApp: 'App', MiniAppRecord: 'App record', MiniAppJob: 'AI app build',
  MiniAppVersion: 'App version', AiSettings: 'AI settings', AiAgent: 'AI seller settings', AiUsage: 'AI usage', CapiSettings: 'Meta ads settings',
  CapiEvent: 'Meta ads event', ConversationScore: 'AI chat score', ScoringInsight: 'AI chat insights', PushToken: 'Notification device',
  RateLimitHit: 'Rate limit', PlatformUser: 'Wabio staff member', PlatformInvite: 'Wabio team invite', DealItem: 'Deal line item',
  Product: 'Product or service', WhatsAppAccount: 'WhatsApp connection', InstagramAccount: 'Instagram connection', TelegramAccount: 'Telegram connection',
  TelegramBusinessConnection: 'Telegram Business', KaspiShop: 'Kaspi store connection', KaspiOrder: 'Kaspi order', WebhookEvent: 'Incoming channel event',
}
const EN_ACTION: Record<string, string> = { create: 'created', update: 'updated', upsert: 'saved', delete: 'deleted', createMany: 'created several', updateMany: 'updated several', deleteMany: 'deleted several' }
const humanize = (m: string) => m.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^(.)(.*)$/, (_, a: string, b: string) => a + b.toLowerCase())

function modelLabel(model: string, locale: 'ru' | 'kk' | 'en') { return locale === 'en' ? EN_MODEL[model] ?? humanize(model) : MODEL_LABELS[model]?.[locale] ?? model }
function actionLabel(action: string, locale: 'ru' | 'kk' | 'en') { return locale === 'en' ? EN_ACTION[action] ?? action : ACTION_LABELS[action]?.[locale] ?? action }

function actionDotColor(action: string) {
  if (action === 'create' || action === 'createMany') return 'bg-emerald-500'
  if (action === 'delete' || action === 'deleteMany') return 'bg-red-500'
  return 'bg-amber-500'
}

// Показываем не сырой JSON, а только реально изменившиеся поля — при
// "абсолютно всё, даже мелкие правки" сырые снимки целиком были бы
// нечитаемы уже на второй записи.
// Чем запись называется для человека: название задачи, сделки, поля, шаблона… — чтобы «создал(а) Задача» × 20 различались.
function recordName(before: any, after: any): string {
  const row = after ?? before
  if (!row || typeof row !== 'object') return ''
  for (const k of ['title', 'name', 'displayName', 'legalName', 'text', 'body', 'email']) {
    const v = row[k]
    if (typeof v === 'string' && v.trim()) { const one = v.trim().replace(/\s+/g, ' '); return one.length > 60 ? `${one.slice(0, 60)}…` : one }
  }
  return ''
}

function diffRows(before: any, after: any): { key: string; from: unknown; to: unknown }[] {
  if (before && !after) return Object.keys(before).map((k) => ({ key: k, from: before[k], to: undefined }))
  if (!before && after) return Object.keys(after).map((k) => ({ key: k, from: undefined, to: after[k] }))
  if (!before || !after) return []
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  const rows: { key: string; from: unknown; to: unknown }[] = []
  for (const k of keys) {
    const a = JSON.stringify(before[k])
    const b = JSON.stringify(after[k])
    if (a !== b) rows.push({ key: k, from: before[k], to: after[k] })
  }
  return rows
}

function fmtVal(v: unknown) {
  if (v === undefined) return '—'
  if (v === null) return 'null'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

export function ActivityLogView({ scope }: { scope: 'company' | 'admin' }) {
  const { t, locale } = useLocale()
  const [entries, setEntries] = useState<Entry[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [modelFilter, setModelFilter] = useState('')
  const [actorFilter, setActorFilter] = useState('')
  const [team, setTeam] = useState<{ id: string; name: string | null; email: string }[]>([])

  const endpoint = scope === 'admin' ? '/api/admin/activity-log' : '/api/activity-log'
  const actorParam = scope === 'admin' ? 'companyId' : 'actorUserId'

  async function load(reset: boolean) {
    reset ? setLoading(true) : setLoadingMore(true)
    const params = new URLSearchParams()
    if (modelFilter) params.set('model', modelFilter)
    if (actorFilter) params.set(actorParam, actorFilter)
    if (!reset && cursor) params.set('cursor', cursor)
    const res = await fetch(`${endpoint}?${params.toString()}`)
    if (res.ok) {
      const data = await res.json()
      setEntries((prev) => (reset ? data.entries : [...prev, ...data.entries]))
      setCursor(data.nextCursor)
      if (data.team) setTeam(data.team)
    }
    reset ? setLoading(false) : setLoadingMore(false)
  }

  useEffect(() => { load(true) }, [modelFilter, actorFilter]) // eslint-disable-line react-hooks/exhaustive-deps

  const knownModels = [...new Set(entries.map((e) => e.model))]

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <History className="size-5 text-primary" />
        <h3 className="font-display text-lg font-semibold">{t('activityLog.title')}</h3>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <select value={modelFilter} onChange={(e) => setModelFilter(e.target.value)} className="h-9 rounded-full border border-border bg-card px-3 text-xs outline-none focus:border-primary">
          <option value="">{t('activityLog.allTypes')}</option>
          {knownModels.map((m) => <option key={m} value={m}>{modelLabel(m, locale)}</option>)}
        </select>
        {scope === 'company' && (
          <select value={actorFilter} onChange={(e) => setActorFilter(e.target.value)} className="h-9 rounded-full border border-border bg-card px-3 text-xs outline-none focus:border-primary">
            <option value="">{t('activityLog.everyone')}</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name || u.email}</option>)}
          </select>
        )}
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t('activityLog.loading')}</p>
      ) : entries.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t('activityLog.empty')}</p>
      ) : (
        <div className="flex flex-col divide-y divide-border">
          {entries.map((e) => {
            const rows = diffRows(e.before, e.after)
            const isOpen = expanded === e.id
            return (
              <div key={e.id} className="py-3">
                <button onClick={() => setExpanded(isOpen ? null : e.id)} className="flex w-full items-start gap-3 text-left">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${actionDotColor(e.action)}`} />
                  <span className="min-w-0 flex-1">
                    <span className="text-sm">
                      <span className="font-semibold">{e.actorName}</span>{' '}
                      {actionLabel(e.action, locale)}{' '}
                      <span className="text-muted-foreground">{modelLabel(e.model, locale)}</span>
                      {recordName(e.before, e.after) && <span className="font-medium"> «{recordName(e.before, e.after)}»</span>}
                      {scope === 'admin' && e.companyName && <span className="text-muted-foreground"> · {e.companyName}</span>}
                    </span>
                    <span className="block text-xs text-muted-foreground">{new Date(e.createdAt).toLocaleString(INTL_LOCALE[locale])}</span>
                  </span>
                  {rows.length > 0 && <ChevronDown className={`mt-1 size-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} />}
                </button>
                {isOpen && rows.length > 0 && (
                  <div className="mt-3 ml-5 overflow-x-auto rounded-xl border border-border">
                    <table className="w-full min-w-[440px] text-left text-xs">
                      <thead><tr className="border-b border-border bg-muted/50"><th className="p-2.5 font-semibold">{t('activityLog.field')}</th><th className="p-2.5 font-semibold">{t('activityLog.wasValue')}</th><th className="p-2.5 font-semibold">{t('activityLog.nowValue')}</th></tr></thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.key} className="border-b border-border last:border-0">
                            <td className="p-2.5 font-mono text-muted-foreground">{r.key}</td>
                            <td className="max-w-[220px] truncate p-2.5">{fmtVal(r.from)}</td>
                            <td className="max-w-[220px] truncate p-2.5">{fmtVal(r.to)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {cursor && (
        <button onClick={() => load(false)} disabled={loadingMore} className="mt-4 w-full rounded-xl border border-border py-2.5 text-sm font-semibold transition hover:bg-muted disabled:opacity-50">
          {loadingMore ? t('activityLog.loading') : t('activityLog.loadMore')}
        </button>
      )}
    </div>
  )
}
