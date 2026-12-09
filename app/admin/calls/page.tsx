import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { canManageTeamKey, requirePlatformUser, teamKeyStatus } from '@/lib/sales-call'
import { companyOptions } from '@/app/admin/calls/companies'
import { SalesCallsView } from '@/components/sales-calls-view'

export const dynamic = 'force-dynamic'

// Админка → «Созвоны с AI»: список созвонов отдела продаж и кнопка «Новый созвон».
export default async function SalesCallsPage() {
  const me = await requirePlatformUser()
  if (!me) redirect('/team/login')
  const [calls, companies, keyStatus] = await Promise.all([
    db.salesCall.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, title: true, status: true, createdBy: true, createdAt: true, costUsd: true, company: { select: { name: true } }, _count: { select: { chunks: true } } },
    }),
    companyOptions(),
    teamKeyStatus(),
  ])
  return (
    <SalesCallsView
      teamKey={{ ...keyStatus, canManage: canManageTeamKey(me.role) }}
      companies={companies}
      calls={calls.map((c) => ({ id: c.id, title: c.title, status: c.status, createdBy: c.createdBy, createdAt: c.createdAt.toISOString(), costUsd: c.costUsd, company: c.company?.name ?? null, chunks: c._count.chunks }))}
    />
  )
}
