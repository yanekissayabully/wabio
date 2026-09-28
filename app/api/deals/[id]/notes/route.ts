import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireDeal(id: string) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return null
  const deal = await db.deal.findUnique({ where: { id } })
  if (!deal || deal.companyId !== dbUser.companyId) return null
  return { dbUser, deal }
}

// GET: примечания к сделке — внутренние заметки команды (клиент их не видит).
// Показываются и в карточке сделки, и прямо в ленте переписки с клиентом.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await requireDeal(id)
  if (!ctx) return Response.json({ error: 'forbidden' }, { status: 403 })

  const notes = await db.dealNote.findMany({
    where: { dealId: id },
    orderBy: { createdAt: 'asc' },
    include: { author: { select: { id: true, name: true, email: true } } },
  })
  return Response.json({ notes })
}

// POST: добавить примечание
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await requireDeal(id)
  if (!ctx) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const text = String(body?.text ?? '').trim()
  if (!text) return Response.json({ error: 'invalid_text' }, { status: 400 })

  const note = await db.dealNote.create({
    data: { dealId: id, authorId: ctx.dbUser.id, text },
    include: { author: { select: { id: true, name: true, email: true } } },
  })
  return Response.json({ ok: true, note })
}
