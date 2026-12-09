import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { SignOutButton } from '@/components/sign-out-button'
import { AdminCompaniesTable } from '@/components/admin-companies-table'
import { PlatformTeamPanel } from '@/components/platform-team-panel'
import { AdminSupportPanel } from '@/components/admin-support-panel'
import { AdminLeadsPanel } from '@/components/admin-leads-panel'
import { ActivityLogView } from '@/components/activity-log-view'
import { companyCode, rankGlobally } from '@/lib/ids'

export const dynamic = 'force-dynamic'

// Панель администратора самой платформы Wabio (не CRM клиента) — вход
// только через /team/login, доступ проверяется по членству в PlatformUser
// (полностью отдельная от клиентских Company/User модель). Биллинг сейчас
// ручной: продажа и счёт — напрямую в WhatsApp, здесь просто фиксируется
// тариф после оплаты.
export default async function AdminPage() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) redirect('/team/login')

  const platformUser = await db.platformUser.findUnique({ where: { email: session.user.email } })
  if (!platformUser) redirect('/team/login')

  const [companies, leads] = await Promise.all([
    db.company.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { users: true, whatsappAccounts: true, deals: true } } },
    }),
    db.siteLead.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
  ])

  // Сквозной номер компании-клиента (W-0007, см. lib/ids.ts) — здесь весь
  // список компаний уже загружен, ранг считаем локально, без лишнего запроса.
  const companySeqById = rankGlobally(companies)

  const data = companies.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    plan: c.plan,
    planUpdatedAt: c.planUpdatedAt?.toISOString() ?? null,
    billingMode: c.billingMode,
    trialEndsAt: c.trialEndsAt?.toISOString() ?? null,
    paidUntil: c.paidUntil?.toISOString() ?? null,
    paidSeats: c.paidSeats,
    addons: c.addons,
    createdAt: c.createdAt.toISOString(),
    _count: c._count,
    code: companyCode(companySeqById.get(c.id) ?? 0),
  }))

  const canManageTeam = platformUser.role === 'OWNER' || platformUser.role === 'ADMIN'

  return (
    <div className="min-h-screen bg-background p-5 md:p-10">
      <div className="mx-auto max-w-5xl xl:max-w-6xl 2xl:max-w-[1440px]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold">Админ-панель Wabio</h1>
            <p className="mt-1 text-sm text-muted-foreground">{platformUser.name || platformUser.email} · тарифы проставляются вручную после оплаты в WhatsApp</p>
          </div>
          <div className="flex items-center gap-2">
            <a href="/admin/calls" className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">Созвоны с AI</a>
            <SignOutButton redirectTo="/team/login" />
          </div>
        </div>
        <div className="mt-6">
          <AdminCompaniesTable companies={data} />
        </div>
        <div className="mt-6">
          <AdminLeadsPanel leads={leads.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }))} />
        </div>
        <div className="mt-6">
          <AdminSupportPanel />
        </div>
        <div className="mt-6">
          <PlatformTeamPanel canInvite={canManageTeam} />
        </div>
        <div className="mt-6">
          <ActivityLogView scope="admin" />
        </div>
      </div>
    </div>
  )
}
