import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// POST: добавить контакт в папку (идемпотентно — повторное добавление не ошибка)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const folder = await db.chatFolder.findUnique({ where: { id } })
  if (!folder || folder.userId !== dbUser.id) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const contactId = String(body?.contactId ?? '')
  if (!contactId) return Response.json({ error: 'missing_contactId' }, { status: 400 })

  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.chatFolderContact.upsert({
    where: { folderId_contactId: { folderId: id, contactId } },
    update: {},
    create: { folderId: id, contactId },
  })
  return Response.json({ ok: true })
}
