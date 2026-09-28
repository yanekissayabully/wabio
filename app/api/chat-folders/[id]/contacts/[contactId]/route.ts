import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// DELETE: убрать контакт из папки
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; contactId: string }> }) {
  const { id, contactId } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const folder = await db.chatFolder.findUnique({ where: { id } })
  if (!folder || folder.userId !== dbUser.id) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.chatFolderContact.deleteMany({ where: { folderId: id, contactId } })
  return Response.json({ ok: true })
}
