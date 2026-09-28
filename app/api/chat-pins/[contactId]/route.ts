import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// PUT: закрепить чат (личное для сотрудника — не влияет на то, что видят коллеги)
export async function PUT(_req: NextRequest, { params }: { params: Promise<{ contactId: string }> }) {
  const { contactId } = await params
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.chatPin.upsert({
    where: { userId_contactId: { userId: dbUser.id, contactId } },
    update: {},
    create: { userId: dbUser.id, contactId },
  })
  return Response.json({ ok: true })
}

// DELETE: открепить чат
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ contactId: string }> }) {
  const { contactId } = await params
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  await db.chatPin.deleteMany({ where: { userId: dbUser.id, contactId } })
  return Response.json({ ok: true })
}
