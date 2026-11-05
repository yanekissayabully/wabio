import { db } from '@/lib/db'
import { requireCompanyAdmin } from '@/lib/capi-admin'
import { resolveDatasetId } from '@/lib/capi'

export const runtime = 'nodejs'

// POST: получить ID датасета у Meta по подключённому WhatsApp-аккаунту и
// сохранить в настройках (вручную копировать из Events Manager не нужно).
export async function POST() {
  const user = await requireCompanyAdmin()
  if (!user) return Response.json({ error: 'forbidden' }, { status: 403 })

  const account = await db.whatsAppAccount.findFirst({
    where: { companyId: user.companyId, status: 'ACTIVE', accessToken: { not: null } },
    orderBy: { createdAt: 'asc' },
  })
  if (!account) return Response.json({ error: 'no_account', message: 'Нет подключённого WhatsApp-номера' }, { status: 400 })

  const result = await resolveDatasetId(account)
  if (!result.ok) return Response.json({ error: 'meta_error', message: result.error }, { status: 502 })

  await db.capiSettings.upsert({
    where: { companyId: user.companyId },
    update: { datasetId: result.datasetId },
    create: { companyId: user.companyId, datasetId: result.datasetId },
  })
  return Response.json({ ok: true, datasetId: result.datasetId })
}
