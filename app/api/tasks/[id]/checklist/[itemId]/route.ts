import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireTask(id: string) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return null
  const task = await db.task.findUnique({ where: { id } })
  if (!task || task.companyId !== dbUser.companyId) return null
  return task
}

// PATCH: отметить пункт выполненным / изменить текст
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await params
  const task = await requireTask(id)
  if (!task) return Response.json({ error: 'forbidden' }, { status: 403 })

  const item = await db.taskChecklistItem.findUnique({ where: { id: itemId } })
  if (!item || item.taskId !== id) return Response.json({ error: 'not_found' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}
  if (typeof body?.done === 'boolean') data.done = body.done
  if (typeof body?.text === 'string' && body.text.trim()) data.text = body.text.trim()

  const updated = await db.taskChecklistItem.update({ where: { id: itemId }, data })
  return Response.json({ ok: true, item: updated })
}

// DELETE: удалить пункт чек-листа
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await params
  const task = await requireTask(id)
  if (!task) return Response.json({ error: 'forbidden' }, { status: 403 })

  const item = await db.taskChecklistItem.findUnique({ where: { id: itemId } })
  if (!item || item.taskId !== id) return Response.json({ error: 'not_found' }, { status: 404 })

  await db.taskChecklistItem.delete({ where: { id: itemId } })
  return Response.json({ ok: true })
}
