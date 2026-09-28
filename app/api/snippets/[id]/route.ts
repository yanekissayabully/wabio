import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await params

  const existing = await db.snippet.findUnique({ where: { id } })
  if (!existing || existing.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const data: { title?: string; body?: string } = {}
  if (typeof body?.title === 'string' && body.title.trim()) data.title = body.title.trim()
  if (typeof body?.body === 'string' && body.body.trim()) data.body = body.body.trim()

  const snippet = await db.snippet.update({ where: { id }, data })
  return Response.json({ ok: true, snippet })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await params

  const existing = await db.snippet.findUnique({ where: { id } })
  if (!existing || existing.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  await db.snippet.delete({ where: { id } })
  return Response.json({ ok: true })
}
