import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { InboxTabs } from '@/components/inbox-tabs'
import { companyCode, contactCode, rankByGroup } from '@/lib/ids'
import { canManageTemplates } from '@/lib/permissions'
import { INITIAL_MESSAGES, lastMessagesByContact, messagePage, serializeMessage } from '@/lib/chat-messages'

export const dynamic = 'force-dynamic'

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ chat?: string | string[] }> }) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) redirect('/login')
  if (!session.user.emailVerified) redirect(`/verify-email?email=${encodeURIComponent(session.user.email)}`)

  const dbUser = await db.user.findUnique({ where: { email: session.user.email }, include: { company: true } })
  if (!dbUser) redirect('/login')

  // orderBy обязателен: без него Postgres не гарантирует порядок, а первый
  // элемент массива используется как номер "по умолчанию" в разных местах —
  // без сортировки это было недетерминированно (источник путаницы "шлёт не
  // с того номера").
  const whatsappAccounts = await db.whatsAppAccount.findMany({ where: { companyId: dbUser.companyId }, orderBy: { createdAt: 'asc' } })
  // Токен в выборку не берём — на страницу уходит только то, что нужно показать.
  const instagramAccounts = await db.instagramAccount.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { createdAt: 'asc' },
    select: { id: true, username: true, status: true },
  })
  const telegramAccounts = await db.telegramAccount.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { createdAt: 'asc' },
    select: { id: true, username: true, status: true },
  })
  const telegramConnections = await db.telegramBusinessConnection.findMany({
    where: { account: { companyId: dbUser.companyId } },
    orderBy: { createdAt: 'asc' },
    select: { id: true, ownerName: true, ownerUsername: true, canReply: true, isEnabled: true, account: { select: { username: true } } },
  })
  const contactsRaw = await db.contact.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { lastMessageAt: 'desc' },
    include: {
      tagLinks: { include: { tag: true } },
    },
  })
  // Список чатов показывает только последнее сообщение каждого контакта; полная переписка — у открытого чата
  // (ниже). Раньше сюда грузились ВСЕ сообщения всех контактов при каждом обновлении страницы.
  const lastByContact = await lastMessagesByContact(dbUser.companyId)

  // Открытая (не в won/lost этапе) сделка на контакт — нужна, чтобы пометить
  // диалог "рабочим чатом" прямо из переписки (флаг isWorkingChat на сделке).
  const openDeals = await db.deal.findMany({
    where: { companyId: dbUser.companyId, pipelineStage: { isWon: false, isLost: false } },
    orderBy: { updatedAt: 'desc' },
    include: { assignee: { select: { id: true, name: true, email: true } } },
  })
  const dealByContact = new Map<string, (typeof openDeals)[number]>()
  for (const deal of openDeals) if (!dealByContact.has(deal.contactId)) dealByContact.set(deal.contactId, deal)

  // Для фильтра "по ответственному" в чатах/сделках — только OWNER/ADMIN видят
  // этот фильтр в интерфейсе, но список безопасно передать всем.
  const teamMembers = await db.user.findMany({ where: { companyId: dbUser.companyId }, select: { id: true, name: true, email: true } })

  // Папки и закреплённые чаты — личные для каждого сотрудника (как в Телеграм).
  const [folders, pins] = await Promise.all([
    db.chatFolder.findMany({ where: { userId: dbUser.id }, orderBy: { order: 'asc' }, include: { contacts: { select: { contactId: true } } } }),
    db.chatPin.findMany({ where: { userId: dbUser.id }, select: { contactId: true } }),
  ])
  const pinnedIds = new Set(pins.map((p) => p.contactId))
  const foldersData = folders.map((f) => ({ id: f.id, name: f.name, order: f.order, contactIds: f.contacts.map((c) => c.contactId) }))

  // Права доступа: AGENT видит только свои и ещё не разобранные (без
  // ответственного) диалоги. OWNER/ADMIN видят всё.
  const contacts =
    dbUser.role === 'AGENT'
      ? contactsRaw.filter((c) => {
          const deal = dealByContact.get(c.id)
          return !deal || !deal.assigneeId || deal.assigneeId === dbUser.id
        })
      : contactsRaw

  const chatParam = (await searchParams).chat
  const selectedId = typeof chatParam === 'string' ? chatParam : null
  // Открытый чат должен быть среди видимых этому сотруднику (агент не видит чужие диалоги).
  const selectedVisible = selectedId ? contacts.some((c) => c.id === selectedId) : false
  const selectedPage = selectedVisible && selectedId ? await messagePage(selectedId, INITIAL_MESSAGES) : null

  // Сквозные номера (W-0007-C-0012) — считаются на лету по порядку создания,
  // см. lib/ids.ts. companySeq — ранг компании среди вообще всех компаний
  // на платформе (для этого одна лёгкая COUNT-выборка, не гонять весь список).
  const companySeq = (await db.company.count({ where: { createdAt: { lt: dbUser.company.createdAt } } })) + 1
  const myCompanyCode = companyCode(companySeq)
  const contactSeqById = rankByGroup(contactsRaw, (c) => c.companyId)

  const data = [{
    id: dbUser.company.id,
    name: dbUser.company.name,
    code: myCompanyCode,
    contacts: contacts.map((contact) => {
      const lastMsg = lastByContact.get(contact.id)
      const deal = dealByContact.get(contact.id)
      return {
        id: contact.id,
        waId: contact.waId,
        channel: contact.channel,
        username: contact.username,
        name: contact.name,
        code: contactCode(companySeq, contactSeqById.get(contact.id) ?? 0),
        lastMessageAt: contact.lastMessageAt?.toISOString() ?? null,
        whatsappAccountId: lastMsg?.whatsappAccountId ?? whatsappAccounts[0]?.id ?? '',
        dealId: deal?.id ?? null,
        dealIsWorkingChat: deal?.isWorkingChat ?? false,
        chatStatus: deal?.chatStatus ?? null,
        assigneeId: deal?.assigneeId ?? null,
        assigneeName: deal?.assignee?.name || deal?.assignee?.email || null,
        pinned: pinnedIds.has(contact.id),
        tags: contact.tagLinks.map((l) => l.tag),
        // У открытого чата — его история (последние INITIAL_MESSAGES), у остальных — только последнее сообщение.
        messages: contact.id === selectedId && selectedPage ? selectedPage.messages : lastMsg ? [serializeMessage(lastMsg)] : [],
        messagesLoaded: contact.id === selectedId && !!selectedPage,
        hasOlderMessages: contact.id === selectedId && selectedPage ? selectedPage.hasMore : false,
      }
    }),
  }]

  // Кабинет открывается и без подключённого номера WhatsApp/Instagram — можно спокойно
  // посмотреть систему; подсказку "подключите номер" показывает сама панель (InboxTabs).

  return (
    <div className="min-h-screen bg-background">
      <InboxTabs
        companyName={dbUser.company.name}
        companyCode={myCompanyCode}
        email={session.user.email}
        companies={data}
        canInvite={dbUser.role === 'OWNER' || dbUser.role === 'ADMIN'}
        isAdmin={dbUser.role === 'OWNER' || dbUser.role === 'ADMIN'}
        canManageTemplates={canManageTemplates(dbUser)}
        userRole={dbUser.role}
        userId={dbUser.id}
        whatsappAccounts={whatsappAccounts.map((a) => ({ id: a.id, displayPhoneNumber: a.displayPhoneNumber ?? a.phoneNumberId, status: a.status, isCoexistence: a.isCoexistence }))}
        instagramAccounts={instagramAccounts}
        telegramAccounts={telegramAccounts}
        telegramConnections={telegramConnections.map((c) => ({ id: c.id, ownerName: c.ownerName, ownerUsername: c.ownerUsername, canReply: c.canReply, isEnabled: c.isEnabled, botUsername: c.account.username }))}
        teamMembers={teamMembers}
        folders={foldersData}
      />
    </div>
  )
}
