'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ListTodo, Send as SendIcon, MessageCircle, IdCard, Settings as SettingsIcon, LayoutGrid } from 'lucide-react'
import { InboxView } from '@/components/inbox-view'
import { SettingsView } from '@/components/settings-view'
import { DealsBoard } from '@/components/deals-board'
import { TemplatesPanel } from '@/components/templates-panel'
import { SnippetsPanel } from '@/components/snippets-panel'
import { TasksPanel } from '@/components/tasks-panel'
import { TodayView } from '@/components/today-view'
import { AppsView } from '@/components/apps-view'
import { NotificationCenter } from '@/components/notification-center'
import { SupportWidget } from '@/components/support-widget'
import { InboxHeader } from '@/components/inbox-header'
import { useLocale } from '@/lib/i18n/context'
import { useIsDesktop } from '@/lib/use-is-desktop'

type Tab = 'today' | 'chats' | 'deals' | 'tasks' | 'templates' | 'apps' | 'settings'

export function InboxTabs({
  companyName, companyCode, email, companies, canInvite, whatsappAccounts, instagramAccounts, telegramAccounts, telegramConnections, userId, isAdmin, canManageTemplates, userRole, teamMembers, folders,
}: {
  companyName: string; companyCode: string; email: string
  companies: any[]; canInvite: boolean; whatsappAccounts: { id: string; displayPhoneNumber: string; status: string; isCoexistence: boolean }[]
  userId: string; isAdmin: boolean; canManageTemplates: boolean; userRole: string
  instagramAccounts: { id: string; username: string | null; status: string }[]
  telegramAccounts: { id: string; username: string | null; status: string }[]
  telegramConnections: { id: string; ownerName: string | null; ownerUsername: string | null; canReply: boolean; isEnabled: boolean; botUsername: string | null }[]
  teamMembers: { id: string; name: string | null; email: string }[]
  folders: { id: string; name: string; order: number; contactIds: string[] }[]
}) {
  // ?tab=settings — например, возврат из Instagram после подключения.
  const tabParam = useSearchParams().get('tab')
  const TABS: Tab[] = ['today', 'chats', 'deals', 'tasks', 'templates', 'apps', 'settings']
  const parseTab = (v: string | null): Tab => (TABS.includes(v as Tab) ? (v as Tab) : 'chats')
  const [tab, setTab] = useState<Tab>(parseTab(tabParam))
  // null — ещё не знаем ширину экрана (сервер/гидратация); дальше рисуем инбокс один раз, под нужный экран.
  const isDesktop = useIsDesktop()
  const router = useRouter()

  // Текущая вкладка — в адресе (?tab=…): обновление страницы, «Назад/Вперёд» и скопированная ссылка открывают её же.
  // Раздел настроек (?section=) сохраняем только на вкладке «Настройки», открытый чат (?chat=) — только в «Чатах».
  function changeTab(next: Tab) {
    setTab(next)
    try {
      const cur = new URL(window.location.href)
      const params = new URLSearchParams()
      if (next !== 'chats') params.set('tab', next)
      if (next === 'settings' && cur.searchParams.get('tab') === 'settings' && cur.searchParams.get('section')) params.set('section', cur.searchParams.get('section')!)
      if (next === 'chats' && cur.searchParams.get('chat')) params.set('chat', cur.searchParams.get('chat')!)
      const url = `/inbox${params.toString() ? `?${params}` : ''}`
      if (url !== `${cur.pathname}${cur.search}`) window.history.pushState(null, '', url)
    } catch { /* адрес не обновился — вкладка всё равно переключена */ }
  }
  useEffect(() => {
    const onPop = () => setTab(parseTab(new URL(window.location.href).searchParams.get('tab')))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Из «Сегодня» — сразу в нужный чат (открытый чат живёт в ?chat=id, см. inbox-view.tsx).
  const openChat = (contactId: string) => {
    setTab('chats')
    router.push(`/inbox?chat=${contactId}`, { scroll: false })
  }
  const isOwner = userRole === 'OWNER'
  const { t } = useLocale()
  // Открытый чат живёт в ?chat=id (см. inbox-view.tsx) — читаем тот же
  // параметр здесь, чтобы спрятать нижнюю навигацию, когда пользователь
  // внутри полноэкранного диалога (иначе она рисуется поверх оверлея —
  // у обоих z-40, порядок в DOM решает, и нижняя панель как раз рисуется
  // последней).
  const searchParams = useSearchParams()
  const chatOpen = tab === 'chats' && !!searchParams.get('chat')

  // Задачи и Шаблоны — и отдельные вкладки (на тесте их не нашли: раньше на десктопе они были только в полоске у
  // переписки, которая раскрывается при наведении), и по-прежнему в этой полоске для быстрого доступа из чата.
  const DESKTOP_TABS = [
    ['today', t('app.tabs.today')],
    ['chats', t('app.tabs.chats')],
    ['deals', t('app.tabs.deals')],
    ['tasks', t('app.tabs.tasks')],
    ['templates', t('app.tabs.templates')],
    ['apps', t('app.tabs.apps')],
    ['settings', t('app.tabs.settings')],
  ] as const

  // На мобильном — нижняя панель как в Телеграме: Задачи и Шаблоны здесь уже
  // полноценные вкладки (пользователь прислал скриншот и попросил перенести
  // их вниз), а не блоки, которые нужно было проматывать под перепиской.
  const MOBILE_TABS = [
    ['chats', t('app.tabs.chats'), MessageCircle],
    ['deals', t('app.tabs.deals'), IdCard],
    ['tasks', t('app.tabs.tasks'), ListTodo],
    ['templates', t('app.tabs.templates'), SendIcon],
    ['apps', t('app.tabs.apps'), LayoutGrid],
    ['settings', t('app.tabs.settings'), SettingsIcon],
  ] as const

  return (
    // На мобильном/планшете — страница растёт и скроллится целиком
    // (min-h-screen), навигация — нижняя панель фиксированной высоты, как в
    // Телеграме (пользователь прислал скриншот). От lg — фиксированная
    // высота ровно в экран (h-dvh), вся навигация в одном хедер-баре сверху
    // на всю ширину — так просил раньше, "как в Битрикс24".
    <div className="flex min-h-screen flex-col lg:h-dvh lg:overflow-hidden">
      <NotificationCenter />

      <div className="flex items-start justify-between gap-3 p-5 pb-0 md:p-10 md:pb-0 lg:hidden">
        <InboxHeader companyName={companyName} companyCode={companyCode} email={email} />
        <SupportWidget />
      </div>

      <header className="hidden shrink-0 items-center gap-6 border-b border-border bg-card px-6 py-2.5 lg:flex">
        <span className="font-display text-lg font-semibold">Wabio</span>
        <nav className="flex items-center gap-1">
          {DESKTOP_TABS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => changeTab(key)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${tab === key ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-4">
          <SupportWidget />
          <p className="truncate text-xs text-muted-foreground">{companyName} · <span className="font-mono">{companyCode}</span> · {email}</p>
        </div>
      </header>

      <div className="flex-1 pb-16 lg:min-h-0 lg:overflow-y-auto lg:pb-0">
        {/* Каналов ещё нет — систему можно смотреть, но сообщения не пойдут, пока не подключён номер. */}
        {whatsappAccounts.length === 0 && instagramAccounts.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
            <span>{isAdmin ? t('inbox.noChannelsBanner') : t('inbox.noChannelsBannerAgent')}</span>
            {isAdmin && tab !== 'settings' && (
              <button onClick={() => changeTab('settings')} className="shrink-0 rounded-full bg-amber-900 px-4 py-1.5 text-xs font-semibold text-amber-50">
                {t('inbox.noChannelsConnect')}
              </button>
            )}
          </div>
        )}
        {/* grid-cols-1 в базе обязателен, даже до lg: без явной колонки грид
            использует content-based "auto" сайзинг, который может раздуть
            колонку по содержимому и вытолкнуть её за пределы контейнера —
            именно так randomly overflow'ило на мобильном (см. скриншот +
            замер scrollWidth). min-w-0 у детей эту частную проблему не решает. */}
        {tab === 'chats' && (
          <>
            {/* Мобильный/планшетный вид — карточка с отступами. Задачи и
                шаблоны больше не стоят стопкой под перепиской — переехали в
                нижнюю панель (вкладки "Задачи"/"Шаблоны"). */}
            {isDesktop !== true && (
            <div className="p-5 pt-0 md:p-10 md:pt-0 lg:hidden">
              <InboxView companies={companies} teamMembers={teamMembers} isAdmin={isAdmin} initialFolders={folders} layout="mobile" />
            </div>
            )}

            {/* Десктоп — во всю ширину и высоту экрана под хедером: рельс
                папок + список чатов + переписка (все внутри InboxView)
                занимают всё место, кроме узкой полоски с задачами/шаблонами
                у правого края. Полоска — сворачиваемая: обычно ~64px с
                иконками, при наведении "выезжает" поверх переписки (не
                толкает её — position:absolute, layout не дёргается). */}
            {isDesktop !== false && (
            <div className="hidden lg:flex lg:h-full">
              <InboxView companies={companies} teamMembers={teamMembers} isAdmin={isAdmin} initialFolders={folders} layout="desktop" />
              <div className="relative w-16 shrink-0">
                <aside className="group absolute inset-y-0 right-0 z-30 flex w-16 flex-col overflow-hidden border-l border-border bg-card transition-[width] duration-200 ease-out hover:w-[400px] hover:shadow-2xl">
                  <div className="flex flex-1 flex-col items-center gap-4 overflow-hidden py-4 group-hover:hidden">
                    <span className="grid size-10 place-items-center rounded-full bg-primary/10 text-primary" title={t('inboxTabs.myTasks')}><ListTodo className="size-5" /></span>
                    <span className="grid size-10 place-items-center rounded-full bg-primary/10 text-primary" title={t('inboxTabs.messageTemplates')}><SendIcon className="size-5" /></span>
                  </div>
                  <div className="hidden flex-1 flex-col gap-5 overflow-y-auto p-4 group-hover:flex">
                    <TasksPanel mineOnly currentUserId={userId} canDelete={isAdmin} />
                    <TemplatesPanel whatsappAccounts={whatsappAccounts} canManage={canManageTemplates} />
                    <SnippetsPanel />
                  </div>
                </aside>
              </div>
            </div>
            )}
          </>
        )}

        {/* Задачи и Шаблоны как отдельные полноэкранные вкладки — только
            на мобильном (в нижней панели). На десктопе до них не добраться
            через tab — там своя сворачиваемая полоска у переписки. */}
        {/* «Сегодня»: на десктопе — своя вкладка; на телефоне — вверху вкладки «Задачи» (нижняя панель и так полна). */}
        {tab === 'today' && (
          <div className="p-5 md:p-10">
            <TodayView onOpenChat={openChat} />
          </div>
        )}

        {tab === 'tasks' && (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-5 md:p-10">
            <div className="lg:hidden"><TodayView onOpenChat={openChat} /></div>
            <TasksPanel mineOnly currentUserId={userId} canDelete={isAdmin} />
          </div>
        )}

        {tab === 'templates' && (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-5 md:p-10">
            <TemplatesPanel whatsappAccounts={whatsappAccounts} canManage={canManageTemplates} />
            <SnippetsPanel />
          </div>
        )}

        {tab === 'apps' && (
          <div className="p-5 md:p-10">
            <AppsView onOpenChat={openChat} />
          </div>
        )}

        {tab === 'deals' && (
          <div className="p-5 md:p-10">
            <div className="mx-auto max-w-5xl xl:max-w-6xl 2xl:max-w-[1440px]">
              <DealsBoard currentUserId={userId} isAdmin={isAdmin} />
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <SettingsView
            companyName={companyName}
            companyCode={companyCode}
            email={email}
            isAdmin={isAdmin}
            isOwner={isOwner}
            canInvite={canInvite}
            userId={userId}
            teamMembers={teamMembers}
            whatsappAccounts={whatsappAccounts}
            instagramAccounts={instagramAccounts}
            telegramAccounts={telegramAccounts}
            telegramConnections={telegramConnections}
          />
        )}
      </div>

      {/* Нижняя панель на мобильном — как в Телеграме (пользователь прислал
          скриншот): Сделки/Задачи/Шаблоны/Настройки переехали сюда с
          верхних вкладок-пилюль, освобождая место под шапкой для самого
          важного — переписки. safe-area-отступ — чтобы не упиралась в
          домашнюю полоску iPhone. */}
      <nav
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card lg:hidden ${chatOpen ? 'hidden' : 'flex'}`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {MOBILE_TABS.map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => changeTab(key)}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition ${tab === key ? 'text-primary' : 'text-muted-foreground'}`}
          >
            <Icon className="size-5" />
            {label}
          </button>
        ))}
      </nav>
    </div>
  )
}
