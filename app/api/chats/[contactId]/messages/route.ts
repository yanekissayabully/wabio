import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { OLDER_PAGE, messagePage } from '@/lib/chat-messages'

export const runtime = 'nodejs'

// GET ?before=<ISO дата>&limit=<n>: более ранние сообщения чата (подгрузка вверх по кнопке).
// Права те же, что в инбоксе: контакт своей компании, а агент видит только свои и неразобранные диалоги.
export async function GET(req: NextRequest, { params }: { params: Promise<{ contactId: string }> }) {
  const { contactId } = await params
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const contact = await db.contact.findUnique({ where: { id: contactId }, select: { companyId: true } })
  if (!contact || contact.companyId !== user.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (user.role === 'AGENT') {
    const deal = await db.deal.findFirst({
      where: { contactId, pipelineStage: { isWon: false, isLost: false } },
      orderBy: { updatedAt: 'desc' },
      select: { assigneeId: true },
    })
    if (deal?.assigneeId && deal.assigneeId !== user.id) return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const q = new URL(req.url).searchParams
  const beforeRaw = q.get('before')
  const before = beforeRaw ? new Date(beforeRaw) : undefined
  if (before && Number.isNaN(before.getTime())) return Response.json({ error: 'invalid_before' }, { status: 400 })
  const limit = Math.min(200, Math.max(1, Number(q.get('limit')) || OLDER_PAGE))

  return Response.json(await messagePage(contactId, limit, before))
}
