import { NextRequest, after } from 'next/server'
import { db } from '@/lib/db'
import { gateLimit } from '@/lib/billing'
import { auth } from '@/lib/auth/server'
import { dealCode } from '@/lib/ids'
import { companySeq as getCompanySeq, contactRanks, dealRanks } from '@/lib/chat-list'
import { dispatchStageEvent } from '@/lib/capi'
import { firstStageFor } from '@/lib/pipelines'
import { onDealCreated } from '@/lib/deal-events'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: все сделки компании (для канбан-доски — группировка по stage на фронте)
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  // Права доступа: AGENT видит только свои и ещё не разобранные сделки.
  const where =
    dbUser.role === 'AGENT'
      ? { companyId: dbUser.companyId, OR: [{ assigneeId: dbUser.id }, { assigneeId: null }] }
      : { companyId: dbUser.companyId }

  // Сквозной номер сделки (W-0007-C-0012-D-0034, см. lib/ids.ts) должен быть
  // одинаковым для всех, кто смотрит на одну и ту же сделку — поэтому ранг
  // считаем по ВСЕМ сделкам компании, а не только по тем, что видны этому
  // пользователю (иначе у Менеджера с ограниченным доступом номера бы не
  // совпадали с тем, что видит Владелец).
  // Номера (W-0001-C-0012-D-0001) считаем в базе только для этих сделок — раньше ради них грузились все контакты
  // и все сделки компании (у крупных клиентов это тысячи строк на каждое обновление доски).
  const [deals, companySeq] = await Promise.all([
    db.deal.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        contact: { select: { id: true, name: true, waId: true } },
        assignee: { select: { id: true, name: true, email: true } },
        customValues: true,
        tagLinks: { include: { tag: true } },
        // Открытых (невыполненных) задач у сделки нет — сигнал "про неё
        // забыли", отдельно от самого факта, что она давно не двигалась.
        _count: { select: { tasks: { where: { done: false } } } },
      },
    }),
    getCompanySeq(dbUser.companyId),
  ])
  const [contactSeqById, dealSeqById, payRows] = await Promise.all([
    contactRanks(dbUser.companyId, [...new Set(deals.map((d) => d.contactId))]),
    dealRanks(dbUser.companyId, deals.map((d) => d.id)),
    // Сколько оплачено по сделке (подтверждённые оплаты минус возвраты) — для бейджа «Долг» на доске.
    db.payment.groupBy({ by: ['dealId', 'kind'], where: { companyId: dbUser.companyId, status: 'CONFIRMED', dealId: { not: null } }, _sum: { amount: true } }),
  ])
  const paidByDeal = new Map<string, number>()
  for (const r of payRows) {
    if (!r.dealId) continue
    const sign = r.kind === 'REFUND' ? -1 : 1
    paidByDeal.set(r.dealId, (paidByDeal.get(r.dealId) ?? 0) + sign * (r._sum.amount ?? 0))
  }

  return Response.json({
    deals: deals.map((d) => ({
      ...d,
      tags: d.tagLinks.map((l) => l.tag),
      tagLinks: undefined,
      code: dealCode(companySeq, contactSeqById.get(d.contactId) ?? 0, dealSeqById.get(d.id) ?? 0),
      paid: paidByDeal.get(d.id) ?? null,
    })),
  })
}

// POST: создать сделку вручную (обычно сделки создаются автоматически на
// входящее сообщение — см. webhook — но менеджер может завести и сам)
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const contactId = String(body?.contactId ?? '')
  const title = String(body?.title ?? '').trim()
  if (!contactId || !title) {
    return Response.json({ error: 'missing_fields', message: 'Нужны contactId и title' }, { status: 400 })
  }

  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const limitBlocked = await gateLimit(dbUser.companyId, 'openDeals')
  if (limitBlocked) return limitBlocked

  // Этап — можно указать явно (например, сразу завести в "Предзаказ"), по
  // умолчанию — первый этап воронки.
  let stageId = typeof body?.stageId === 'string' ? body.stageId : null
  if (stageId) {
    const stage = await db.pipelineStage.findUnique({ where: { id: stageId } })
    if (!stage || stage.companyId !== dbUser.companyId) stageId = null
  }
  if (!stageId) {
    const firstStage = await firstStageFor(dbUser.companyId)
    if (!firstStage) return Response.json({ error: 'no_stages', message: 'В воронке нет ни одного этапа' }, { status: 400 })
    stageId = firstStage.id
  }

  // Ответственный — можно назначить сразу коллеге, по умолчанию — на себя.
  let assigneeId: string | null = dbUser.id
  if (typeof body?.assigneeId !== 'undefined') {
    if (body.assigneeId === null || body.assigneeId === '') {
      assigneeId = null
    } else {
      const assignee = await db.user.findUnique({ where: { id: body.assigneeId } })
      assigneeId = assignee && assignee.companyId === dbUser.companyId ? assignee.id : dbUser.id
    }
  }

  const budget = typeof body?.budget === 'number' && body.budget > 0 ? Math.round(body.budget) : null

  // Заведена сразу в закрытом этапе — сразу и дата закрытия (по ней считают аналитику).
  const closing = await db.pipelineStage.findUnique({ where: { id: stageId }, select: { isWon: true, isLost: true } })
  const deal = await db.deal.create({
    data: {
      companyId: dbUser.companyId, contactId, title, assigneeId, stageId, budget, assignedAt: assigneeId ? new Date() : null,
      ...(closing?.isWon ? { wonAt: new Date(), chatStatus: 'CLOSED' as const } : {}),
      ...(closing?.isLost ? { lostAt: new Date(), chatStatus: 'CLOSED' as const } : {}),
    },
  })
  // Сделка создана сразу в этапе, привязанном к событию Meta (lib/capi.ts).
  after(() => dispatchStageEvent(deal.id))
  onDealCreated(deal.id)
  return Response.json({ ok: true, deal })
}
