import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: задачи компании; ?dealId=... фильтрует по сделке (для карточки сделки)
export async function GET(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const dealId = req.nextUrl.searchParams.get('dealId')
  const tasks = await db.task.findMany({
    where: { companyId: dbUser.companyId, ...(dealId ? { dealId } : {}) },
    orderBy: [{ done: 'asc' }, { dueAt: 'asc' }],
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      checklist: { orderBy: { order: 'asc' } },
      deal: { select: { id: true, title: true } }, // в общем списке видно, к какому заказу задача
    },
  })
  return Response.json({ tasks: tasks.map((t) => ({ ...t, resultMediaUrl: undefined, hasResultFile: !!t.resultMediaUrl })) })
}

// POST: создать задачу — с описанием и чек-листом сразу при создании
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const title = String(body?.title ?? '').trim()
  if (!title) return Response.json({ error: 'invalid_title' }, { status: 400 })

  // Ответственный и сделка — только из своей компании (чужие id молча отбрасываем).
  const assigneeId = body?.assigneeId
    ? (await db.user.findFirst({ where: { id: String(body.assigneeId), companyId: dbUser.companyId }, select: { id: true } }))?.id ?? null
    : null
  const dealId = body?.dealId
    ? (await db.deal.findFirst({ where: { id: String(body.dealId), companyId: dbUser.companyId }, select: { id: true } }))?.id ?? null
    : null
  const checklist: string[] = Array.isArray(body?.checklist) ? body.checklist.filter((t: unknown) => typeof t === 'string' && t.trim()) : []

  const task = await db.task.create({
    data: {
      companyId: dbUser.companyId,
      title,
      description: body?.description ? String(body.description) : null,
      dealId,
      assigneeId,
      createdById: dbUser.id,
      assignedAt: assigneeId ? new Date() : null,
      dueAt: body?.dueAt ? new Date(body.dueAt) : null,
      checklist: { create: checklist.map((text, i) => ({ text: text.trim(), order: i })) },
    },
    include: { checklist: { orderBy: { order: 'asc' } }, assignee: { select: { id: true, name: true, email: true } } },
  })
  return Response.json({ ok: true, task })
}
