import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { InboxTabs } from '@/components/inbox-tabs'
import { companyCode } from '@/lib/ids'
import { canManageTemplates } from '@/lib/permissions'
import { chatRows, companySeq, initialChatIds } from '@/lib/chat-list'

export const dynamic = 'force-dynamic'

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ chat?: string | string[] }> }) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) redirect('/login')
  if (!session.user.emailVerified) redirect(`/verify-email?email=${encodeURIComponent(session.user.email)}`)

  const dbUser = await db.user.findUnique({ where: { email: session.user.email }, include: { company: true } })
  if (!dbUser) redirect('/login')

  const chatParam = (await searchParams).chat
  const selectedId = typeof chatParam === 'string' ? chatParam : null

  // Всё независимое — параллельно. Список чатов — первая порция (lib/chat-list.ts), а не все контакты компании:
  // у крупных клиентов их тысячи, и полная выгрузка на каждое обновление тормозила инбокс.
  // orderBy у номеров обязателен: первый в списке — номер «по умолчанию».
  const [whatsappAccounts, instagramAccounts, telegramAccounts, telegramConnections, teamMembers, folders, firstPage, seq] = await Promise.all([
    db.whatsAppAccount.findMany({ where: { companyId: dbUser.companyId }, orderBy: { createdAt: 'asc' } }),
    db.instagramAccount.findMany({ where: { companyId: dbUser.companyId }, orderBy: { createdAt: 'asc' }, select: { id: true, username: true, status: true } }),
    db.telegramAccount.findMany({ where: { companyId: dbUser.companyId }, orderBy: { createdAt: 'asc' }, select: { id: true, username: true, status: true } }),
    db.telegramBusinessConnection.findMany({
      where: { account: { companyId: dbUser.companyId } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, ownerName: true, ownerUsername: true, canReply: true, isEnabled: true, account: { select: { username: true } } },
    }),
    db.user.findMany({ where: { companyId: dbUser.companyId }, select: { id: true, name: true, email: true } }),
    // Папки — личные для каждого сотрудника (как в Телеграм).
    db.chatFolder.findMany({ where: { userId: dbUser.id }, orderBy: { order: 'asc' }, include: { contacts: { select: { contactId: true } } } }),
    initialChatIds(dbUser, selectedId),
    companySeq(dbUser.companyId),
  ])
  const foldersData = folders.map((f) => ({ id: f.id, name: f.name, order: f.order, contactIds: f.contacts.map((c) => c.contactId) }))
  const rows = await chatRows(dbUser, firstPage.ids, { selectedId, fallbackWhatsappAccountId: whatsappAccounts[0]?.id, seq })
  const myCompanyCode = companyCode(seq)

  const data = [{
    id: dbUser.company.id,
    name: dbUser.company.name,
    code: myCompanyCode,
    contacts: rows,
    // Есть ли ещё чаты дальше первой порции — догружаются кнопкой в конце списка (/api/chats/list).
    hasMore: firstPage.hasMore,
    nextOffset: firstPage.nextOffset,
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
