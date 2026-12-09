import { notFound, redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { requirePlatformUser, teamKeyStatus } from '@/lib/sales-call'
import { companyOptions } from '@/app/admin/calls/companies'
import { SalesCallLive } from '@/components/sales-call-live'
import type { CallBrief } from '@/lib/sales-call'

export const dynamic = 'force-dynamic'

// Один созвон: запись звука из вкладки Google Meet, расшифровка, бриф и CRM, собранные AI по ходу разговора.
export default async function SalesCallPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlatformUser()
  if (!me) redirect('/team/login')
  const { id } = await params
  const [call, companies, keyStatus] = await Promise.all([
    db.salesCall.findUnique({
      where: { id },
      include: { chunks: { orderBy: [{ offsetMs: 'asc' }, { createdAt: 'asc' }], select: { id: true, offsetMs: true, speaker: true, text: true } } },
    }),
    companyOptions(),
    teamKeyStatus(),
  ])
  if (!call) notFound()
  return (
    <SalesCallLive
      teamAi={keyStatus.configured}
      companies={companies}
      initial={{
        id: call.id,
        title: call.title,
        status: call.status,
        companyId: call.companyId,
        costUsd: call.costUsd,
        analyzedLen: call.analyzedLen,
        appliedAt: call.appliedAt?.toISOString() ?? null,
        brief: (call.brief as unknown as CallBrief | null) ?? null,
        chunks: call.chunks,
      }}
    />
  )
}
