import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// GET: одна задача со всеми связями — для редактора задачи
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const task = await db.task.findUnique({
    where: { id },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      checklist: { orderBy: { order: 'asc' } },
    },
  })
  if (!task || task.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })
  // resultMediaUrl — внутренний адрес в приватном Blob-хранилище, наружу не
  // отдаём вообще (файл доступен только через прокси /result-file).
  return Response.json({ task: { ...task, resultMediaUrl: undefined, hasResultFile: !!task.resultMediaUrl } })
}

// PATCH: изменить поля задачи (в т.ч. переназначить другому сотруднику)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const task = await db.task.findUnique({ where: { id } })
  if (!task || task.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}
  if (typeof body?.title === 'string') data.title = body.title
  if (typeof body?.description !== 'undefined') data.description = body.description || null
  if (typeof body?.dueAt !== 'undefined') data.dueAt = body.dueAt ? new Date(body.dueAt) : null
  if (typeof body?.resultText !== 'undefined') data.resultText = body.resultText || null
  if (typeof body?.assigneeId !== 'undefined') {
    const nextAssigneeId = body.assigneeId
      ? (await db.user.findFirst({ where: { id: String(body.assigneeId), companyId: dbUser.companyId }, select: { id: true } }))?.id ?? null
      : null
    data.assigneeId = nextAssigneeId
    // Меняем метку времени назначения только если реально сменился ответственный —
    // используется для уведомления "вам назначена задача".
    if (nextAssigneeId !== task.assigneeId) data.assignedAt = nextAssigneeId ? new Date() : null
  }
  if (typeof body?.done === 'boolean') {
    if (body.done) {
      // Нельзя завершить задачу без результата — текстом (в этом же запросе
      // или уже сохранённым ранее) или прикреплённым файлом.
      const resultText = typeof data.resultText !== 'undefined' ? data.resultText : task.resultText
      const hasResult = (typeof resultText === 'string' && resultText.trim()) || task.resultMediaUrl
      if (!hasResult) {
        return Response.json(
          { error: 'result_required', message: 'Нельзя завершить задачу без результата — напишите текст или прикрепите файл' },
          { status: 400 },
        )
      }
    }
    data.done = body.done
    data.doneAt = body.done ? new Date() : null
  }

  const updated = await db.task.update({
    where: { id },
    data,
    include: { assignee: { select: { id: true, name: true, email: true } }, checklist: { orderBy: { order: 'asc' } } },
  })
  return Response.json({ ok: true, task: { ...updated, resultMediaUrl: undefined, hasResultFile: !!updated.resultMediaUrl } })
}

// DELETE — только Владелец/Админ. Менеджер (AGENT) удалить задачу не может
// вообще, даже свою собственную — так решил пользователь, чтобы задачи не
// пропадали без следа.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden', message: 'Удалять задачи может только владелец или администратор' }, { status: 403 })
  }

  const task = await db.task.findUnique({ where: { id } })
  if (!task || task.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.task.delete({ where: { id } })
  return Response.json({ ok: true })
}
