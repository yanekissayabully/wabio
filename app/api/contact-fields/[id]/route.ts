import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { parseOptions } from '@/lib/custom-fields'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// PATCH: изменить название/подсказку/группу поля
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const field = await db.contactCustomField.findUnique({ where: { id } })
  if (!field || field.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}
  if (typeof body?.description === 'string') data.description = body.description.trim() || null
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim()
  if (field.type === 'SELECT' && 'options' in (body ?? {})) {
    const options = parseOptions(body.options)
    if (options.length) data.options = options
  }
  if ('groupId' in (body ?? {})) {
    if (!body.groupId) {
      data.groupId = null
    } else {
      const group = await db.contactFieldGroup.findUnique({ where: { id: body.groupId } })
      data.groupId = group && group.companyId === dbUser.companyId ? group.id : null
    }
  }

  const updated = await db.contactCustomField.update({ where: { id }, data })
  return Response.json({ ok: true, field: updated })
}

// DELETE: удалить поле — пропадёт со всех карточек (значения каскадно удаляются)
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const field = await db.contactCustomField.findUnique({ where: { id } })
  if (!field || field.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  await db.contactCustomField.delete({ where: { id } })
  return Response.json({ ok: true })
}
