import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

const LIMIT = 300

// GET → { waiting: string[], action: { id, reasons }[] } — чаты для вкладок инбокса:
//  «Ждут ответа» — последнее сообщение от клиента, мы не ответили (открытая сделка, чат не закрыт, не рабочий);
//  «Нужно действие» — чек ждёт проверки, задача по сделке просрочена или у открытой сделки нет ответственного.
// Список чатов в инбоксе грузится порциями, поэтому эти множества считаем в базе, а недостающие строки инбокс
// догружает сам. Видимость та же, что в инбоксе: агент — только свои и неразобранные сделки.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const agentOnly = user.role === 'AGENT'

  const waitingRows = await db.$queryRaw<{ contactId: string }[]>`
    SELECT DISTINCT d."contactId"
    FROM "Deal" d
    JOIN "PipelineStage" s ON s.id = d."stageId"
    WHERE d."companyId" = ${user.companyId}
      AND s."isWon" = false AND s."isLost" = false
      AND d."isWorkingChat" = false
      AND d."chatStatus" NOT IN ('CLOSED', 'ARCHIVED')
      AND (${!agentOnly} OR d."assigneeId" = ${user.id} OR d."assigneeId" IS NULL)
      AND (
        SELECT m.direction FROM "Message" m
        WHERE m."contactId" = d."contactId" AND NOT (m.direction = 'OUTBOUND' AND m.automated)
        ORDER BY m."createdAt" DESC LIMIT 1
      ) = 'INBOUND'
    LIMIT ${LIMIT}
  `

  const visibleDeal = agentOnly ? { OR: [{ assigneeId: user.id }, { assigneeId: null }] } : {}
  const openStage = { isWon: false, isLost: false }
  const [pending, overdue, unassigned] = await Promise.all([
    db.payment.findMany({
      where: { companyId: user.companyId, status: 'PENDING', OR: [{ dealId: null, contactId: { not: null } }, { deal: { is: visibleDeal } }] },
      select: { contactId: true, deal: { select: { contactId: true } } },
      take: LIMIT,
    }),
    db.task.findMany({
      where: { companyId: user.companyId, done: false, dueAt: { lt: new Date() }, dealId: { not: null }, ...(agentOnly ? { OR: [{ assigneeId: user.id }, { deal: { is: visibleDeal } }] } : {}) },
      select: { deal: { select: { contactId: true } } },
      take: LIMIT,
    }),
    db.deal.findMany({
      where: { companyId: user.companyId, assigneeId: null, isWorkingChat: false, chatStatus: { notIn: ['CLOSED', 'ARCHIVED'] }, pipelineStage: openStage },
      select: { contactId: true },
      take: LIMIT,
    }),
  ])

  const reasons = new Map<string, Set<string>>()
  const add = (id: string | null | undefined, reason: string) => {
    if (!id) return
    if (!reasons.has(id)) reasons.set(id, new Set())
    reasons.get(id)!.add(reason)
  }
  for (const p of pending) add(p.deal?.contactId ?? p.contactId, 'payment')
  for (const t of overdue) add(t.deal?.contactId, 'task')
  for (const d of unassigned) add(d.contactId, 'unassigned')

  return Response.json({
    waiting: waitingRows.map((r) => r.contactId),
    action: [...reasons].slice(0, LIMIT).map(([id, r]) => ({ id, reasons: [...r] })),
  })
}
