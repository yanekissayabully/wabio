import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: тред техподдержки текущей компании (создаётся лениво самим фактом
// первого сообщения — до этого просто пустой список, без лишней строки в БД).
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const thread = await db.supportThread.findUnique({
    where: { companyId: dbUser.companyId },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  })

  return Response.json({
    messages: thread?.messages.map((m) => ({ id: m.id, body: m.body, fromSupport: m.fromSupport, authorName: m.authorName, createdAt: m.createdAt.toISOString() })) ?? [],
    unread: thread ? thread.messages.filter((m) => m.fromSupport && m.createdAt > thread.clientReadAt).length : 0,
  })
}

// POST: клиент пишет сообщение в поддержку — создаёт тред при первом обращении.
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const text = String(body?.body ?? '').trim()
  if (!text) return Response.json({ error: 'invalid_body' }, { status: 400 })
  if (text.length > 4000) return Response.json({ error: 'too_long' }, { status: 400 })

  const now = new Date()
  const thread = await db.supportThread.upsert({
    where: { companyId: dbUser.companyId },
    update: { lastMessageAt: now, clientReadAt: now },
    create: { companyId: dbUser.companyId, lastMessageAt: now, clientReadAt: now },
  })

  const message = await db.supportMessage.create({
    data: { threadId: thread.id, body: text, fromSupport: false, authorName: dbUser.name || dbUser.email },
  })

  return Response.json({ message: { id: message.id, body: message.body, fromSupport: false, authorName: message.authorName, createdAt: message.createdAt.toISOString() } })
}
