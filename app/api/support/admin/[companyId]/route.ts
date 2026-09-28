import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requirePlatformUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.platformUser.findUnique({ where: { email: session.user.email } })
}

// GET: открыть переписку с конкретной компанией — заодно гасит непрочитанное
// на стороне саппорта (открыл тред — значит увидел).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ companyId: string }> }) {
  const platformUser = await requirePlatformUser()
  if (!platformUser) return Response.json({ error: 'forbidden' }, { status: 403 })
  const { companyId } = await params

  const thread = await db.supportThread.findUnique({
    where: { companyId },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  })
  if (!thread) return Response.json({ messages: [] })

  await db.supportThread.update({ where: { companyId }, data: { supportReadAt: new Date() } })

  return Response.json({
    messages: thread.messages.map((m) => ({ id: m.id, body: m.body, fromSupport: m.fromSupport, authorName: m.authorName, createdAt: m.createdAt.toISOString() })),
  })
}

// POST: ответ саппорта клиенту. Тред должен уже существовать (создаётся
// первым сообщением клиента) — саппорт не начинает переписку первым здесь.
export async function POST(req: NextRequest, { params }: { params: Promise<{ companyId: string }> }) {
  const platformUser = await requirePlatformUser()
  if (!platformUser) return Response.json({ error: 'forbidden' }, { status: 403 })
  const { companyId } = await params

  const body = await req.json().catch(() => null)
  const text = String(body?.body ?? '').trim()
  if (!text) return Response.json({ error: 'invalid_body' }, { status: 400 })
  if (text.length > 4000) return Response.json({ error: 'too_long' }, { status: 400 })

  const thread = await db.supportThread.findUnique({ where: { companyId } })
  if (!thread) return Response.json({ error: 'no_thread' }, { status: 404 })

  const now = new Date()
  await db.supportThread.update({ where: { companyId }, data: { lastMessageAt: now, supportReadAt: now } })
  const message = await db.supportMessage.create({
    data: { threadId: thread.id, body: text, fromSupport: true, authorName: platformUser.name || platformUser.email },
  })

  return Response.json({ message: { id: message.id, body: message.body, fromSupport: true, authorName: message.authorName, createdAt: message.createdAt.toISOString() } })
}
