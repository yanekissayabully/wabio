import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { WhatsAppConnect } from '@/components/whatsapp-connect'
import { TeamPanel } from '@/components/team-panel'
import { InboxTabs } from '@/components/inbox-tabs'
import { InboxHeader } from '@/components/inbox-header'
import { SupportWidget } from '@/components/support-widget'
import { companyCode, contactCode, rankByGroup } from '@/lib/ids'
import { canManageTemplates } from '@/lib/permissions'

export const dynamic = 'force-dynamic'

export default async function InboxPage() {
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
  const contactsRaw = await db.contact.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { lastMessageAt: 'desc' },
    include: {
      messages: { orderBy: { createdAt: 'asc' }, include: { sender: { select: { id: true, name: true, email: true } } } },
      tagLinks: { include: { tag: true } },
    },
  })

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
      const lastMsg = contact.messages.at(-1)
      const deal = dealByContact.get(contact.id)
      return {
        id: contact.id,
        waId: contact.waId,
        channel: contact.channel,
        igUsername: contact.igUsername,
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
        messages: contact.messages.map((m) => ({
          id: m.id,
          direction: m.direction,
          body: m.body,
          type: m.type,
          status: m.status,
          error: m.error,
          mediaId: m.mediaId,
          mediaMimeType: m.mediaMimeType,
          mediaFilename: m.mediaFilename,
          isVoiceNote: m.isVoiceNote,
          createdAt: m.createdAt.toISOString(),
          senderName: m.sender?.name || m.sender?.email || null,
        })),
      }
    }),
  }]

  // Онбординг (номер ещё не подключён) — отдельный, обычный центрированный
  // экран с отступами, его full-bleed раскладка не касается. Как только
  // номер подключён, всю навигацию и раскладку берёт на себя InboxTabs —
  // на десктопе это уже не центрированная колонка, а во весь экран.
  if (whatsappAccounts.length === 0 && instagramAccounts.length === 0) {
    return (
      <div className="min-h-screen bg-background p-5 md:p-10">
        <div className="mx-auto max-w-5xl xl:max-w-6xl 2xl:max-w-[1440px]">
          <div className="flex items-start justify-between gap-3">
            <InboxHeader companyName={dbUser.company.name} companyCode={myCompanyCode} email={session.user.email} />
            <SupportWidget />
          </div>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
            <WhatsAppConnect />
            <TeamPanel canInvite={dbUser.role === 'OWNER' || dbUser.role === 'ADMIN'} isOwner={dbUser.role === 'OWNER'} currentUserId={dbUser.id} />
          </div>
        </div>
      </div>
    )
  }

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
        teamMembers={teamMembers}
        folders={foldersData}
      />
    </div>
  )
}
