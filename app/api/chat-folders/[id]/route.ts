import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireOwnFolder(id: string) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return null
  const folder = await db.chatFolder.findUnique({ where: { id } })
  if (!folder || folder.userId !== dbUser.id) return null
  return folder
}

// PATCH: переименовать и/или переставить папку
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const folder = await requireOwnFolder(id)
  if (!folder) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim()
  if (typeof body?.order === 'number') data.order = body.order

  const updated = await db.chatFolder.update({ where: { id }, data })
  return Response.json({ ok: true, folder: { id: updated.id, name: updated.name, order: updated.order } })
}

// DELETE: удалить папку (не трогает сами чаты — только распределение по папкам)
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const folder = await requireOwnFolder(id)
  if (!folder) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.chatFolder.delete({ where: { id } })
  return Response.json({ ok: true })
}
