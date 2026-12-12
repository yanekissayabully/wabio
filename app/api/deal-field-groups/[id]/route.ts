import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireOwnGroup(id: string) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return null
  const group = await db.dealFieldGroup.findUnique({ where: { id } })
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
  if (Array.isArray(body?.pipelineIds)) {
    const ids = [...new Set((body.pipelineIds as unknown[]).map(String))].slice(0, 50)
    data.pipelineIds = ids.length ? (await db.pipeline.findMany({ where: { companyId: group.companyId, id: { in: ids } }, select: { id: true } })).map((p) => p.id) : []
  }

  const updated = await db.dealFieldGroup.update({ where: { id }, data })
  return Response.json({ ok: true, group: updated })
}

// DELETE: удалить группу — поля из неё не удаляются, просто становятся "без группы"
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const group = await requireOwnGroup(id)
  if (!group) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.dealFieldGroup.delete({ where: { id } })
  return Response.json({ ok: true })
}
