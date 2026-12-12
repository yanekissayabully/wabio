import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { gateAddon } from '@/lib/billing'
import { requireCompanyAdmin } from '@/lib/capi-admin'
import { CAPI_EVENTS, isCapiEvent } from '@/lib/capi'

export const runtime = 'nodejs'

// GET: настройки Meta Conversions API, этапы воронки, журнал отправленных
// событий и последние обращения из рекламы — всё для панели в Настройках.
export async function GET() {
  const user = await requireCompanyAdmin()
  if (!user) return Response.json({ error: 'forbidden' }, { status: 403 })

  const [settings, stages, events, adContacts, account] = await Promise.all([
    db.capiSettings.findUnique({ where: { companyId: user.companyId } }),
    db.pipelineStage.findMany({ where: { companyId: user.companyId }, orderBy: [{ pipeline: { order: 'asc' } }, { pipeline: { createdAt: 'asc' } }, { order: 'asc' }], select: { id: true, name: true, isWon: true, isLost: true, pipelineId: true, pipeline: { select: { name: true } } } }),
    db.capiEvent.findMany({
      where: { companyId: user.companyId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, eventName: true, status: true, error: true, httpStatus: true, dealId: true, createdAt: true },
    }),
    db.contact.findMany({
      where: { companyId: user.companyId, ctwaClid: { not: null } },
      orderBy: { adClickAt: 'desc' },
      take: 10,
      select: { id: true, name: true, waId: true, adHeadline: true, adSourceId: true, adClickAt: true },
    }),
    db.whatsAppAccount.findFirst({ where: { companyId: user.companyId, status: 'ACTIVE', accessToken: { not: null } }, select: { id: true } }),
  ])

  return Response.json({
    settings: {
      enabled: settings?.enabled ?? false,
      datasetId: settings?.datasetId ?? '',
      testEventCode: settings?.testEventCode ?? '',
      currency: settings?.currency ?? 'KZT',
      stageEvents: (settings?.stageEvents as Record<string, string> | null) ?? {},
    },
    stages,
    events,
    adContacts,
    eventOptions: CAPI_EVENTS,
    hasAccount: !!account,
  })
}

// PUT: сохранить настройки. Привязки этапов проверяем: только этапы этой
// компании и только допустимые события.
export async function PUT(req: NextRequest) {
  const user = await requireCompanyAdmin()
  if (!user) return Response.json({ error: 'forbidden' }, { status: 403 })
  const addonBlocked = await gateAddon(user.companyId, 'ads')
  if (addonBlocked) return addonBlocked
  const body = await req.json().catch(() => null)
  if (!body) return Response.json({ error: 'invalid_body' }, { status: 400 })

  const stages = await db.pipelineStage.findMany({ where: { companyId: user.companyId }, select: { id: true } })
  const stageIds = new Set(stages.map((s) => s.id))
  const stageEvents: Record<string, string> = {}
  for (const [stageId, ev] of Object.entries((body.stageEvents ?? {}) as Record<string, unknown>)) {
    if (stageIds.has(stageId) && isCapiEvent(ev)) stageEvents[stageId] = ev
  }

  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const currency = typeof body.currency === 'string' && /^[A-Za-z]{3}$/.test(body.currency.trim()) ? body.currency.trim().toUpperCase() : 'KZT'
  const data = {
    enabled: body.enabled === true,
    datasetId: str(body.datasetId),
    testEventCode: str(body.testEventCode),
    currency,
    stageEvents,
  }
  await db.capiSettings.upsert({
    where: { companyId: user.companyId },
    update: data,
    create: { companyId: user.companyId, ...data },
  })
  return Response.json({ ok: true })
}
