import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// DELETE: удалить примечание — сам автор или Владелец/Админ
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; noteId: string }> }) {
  const { id, noteId } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const deal = await db.deal.findUnique({ where: { id } })
  if (!deal || deal.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  const note = await db.dealNote.findUnique({ where: { id: noteId } })
  if (!note || note.dealId !== id) return Response.json({ error: 'not_found' }, { status: 404 })
  if (note.authorId !== dbUser.id && dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden', message: 'Удалить примечание может только автор, владелец или админ' }, { status: 403 })
  }

  await db.dealNote.delete({ where: { id: noteId } })
  return Response.json({ ok: true })
}
