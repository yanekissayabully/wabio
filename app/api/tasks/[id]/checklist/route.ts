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

// POST: добавить пункт чек-листа к задаче
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const task = await requireTask(id)
  if (!task) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const text = String(body?.text ?? '').trim()
  if (!text) return Response.json({ error: 'invalid_text' }, { status: 400 })

  const count = await db.taskChecklistItem.count({ where: { taskId: id } })
  const item = await db.taskChecklistItem.create({ data: { taskId: id, text, order: count } })
  return Response.json({ ok: true, item })
}
