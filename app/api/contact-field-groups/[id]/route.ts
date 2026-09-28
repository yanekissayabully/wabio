import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireOwnGroup(id: string) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return null
  const group = await db.contactFieldGroup.findUnique({ where: { id } })
  if (!group || group.companyId !== dbUser.companyId) return null
  return group
}

// PATCH: переименовать/переставить группу
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const group = await requireOwnGroup(id)
  if (!group) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim()
  if (typeof body?.order === 'number') data.order = body.order

  const updated = await db.contactFieldGroup.update({ where: { id }, data })
  return Response.json({ ok: true, group: updated })
}

// DELETE: удалить группу — поля из неё не удаляются, просто становятся "без группы"
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const group = await requireOwnGroup(id)
  if (!group) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.contactFieldGroup.delete({ where: { id } })
  return Response.json({ ok: true })
}
