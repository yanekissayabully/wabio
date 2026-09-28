import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// DELETE: удалить тег из каталога компании целиком (снимется со всех сделок
// и контактов, где стоял) — общий объект, поэтому только Владелец/Админ.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden', message: 'Удалять теги может только владелец или админ' }, { status: 403 })
  }

  const tag = await db.tag.findUnique({ where: { id } })
  if (!tag || tag.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.tag.delete({ where: { id } })
  return Response.json({ ok: true })
}
