import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: папки чатов текущего пользователя (личные, как в Телеграм — не общие на компанию)
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const folders = await db.chatFolder.findMany({
    where: { userId: dbUser.id },
    orderBy: { order: 'asc' },
    include: { contacts: { select: { contactId: true } } },
  })

  return Response.json({
    folders: folders.map((f) => ({ id: f.id, name: f.name, order: f.order, contactIds: f.contacts.map((c) => c.contactId) })),
  })
}

// POST: создать папку
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  if (!name) return Response.json({ error: 'invalid_name' }, { status: 400 })

  const count = await db.chatFolder.count({ where: { userId: dbUser.id } })
  const folder = await db.chatFolder.create({
    data: { companyId: dbUser.companyId, userId: dbUser.id, name, order: count },
  })
  return Response.json({ ok: true, folder: { id: folder.id, name: folder.name, order: folder.order, contactIds: [] } })
}
