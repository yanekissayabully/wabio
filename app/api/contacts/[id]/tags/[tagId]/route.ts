import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// DELETE: снять тег с контакта (сам тег в каталоге компании остаётся)
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; tagId: string }> }) {
  const { id, tagId } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const contact = await db.contact.findUnique({ where: { id } })
  if (!contact || contact.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.contactTag.deleteMany({ where: { contactId: id, tagId } })
  return Response.json({ ok: true })
}
