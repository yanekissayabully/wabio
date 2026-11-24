import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { canSeeContact } from '@/lib/chat-access'
import { getAgent } from '@/lib/ai-agent'

export const runtime = 'nodejs'

const FOREVER = new Date('2100-01-01T00:00:00Z')

async function state(companyId: string, contactId: string) {
  const [agent, contact] = await Promise.all([getAgent(companyId), db.contact.findUnique({ where: { id: contactId }, select: { aiPausedUntil: true, channel: true } })])
  const paused = !!contact?.aiPausedUntil && contact.aiPausedUntil > new Date()
  return {
    agentEnabled: agent.enabled && !!contact && agent.channels.includes(contact.channel),
    paused,
    pausedUntil: paused && contact!.aiPausedUntil! < FOREVER ? contact!.aiPausedUntil : null,
  }
}

// GET ?contactId=: отвечает ли AI-продавец в этом чате.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const contactId = new URL(req.url).searchParams.get('contactId') ?? ''
  if (!contactId || !(await canSeeContact(user, contactId))) return Response.json({ error: 'forbidden' }, { status: 403 })
  return Response.json(await state(user.companyId, contactId))
}

// POST { contactId, paused }: менеджер забирает чат себе (AI молчит, пока не включат обратно) или возвращает AI.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null)
  const contactId = String(body?.contactId ?? '')
  if (!contactId || !(await canSeeContact(user, contactId))) return Response.json({ error: 'forbidden' }, { status: 403 })
  await db.contact.update({ where: { id: contactId }, data: { aiPausedUntil: body?.paused ? FOREVER : null } })
  return Response.json(await state(user.companyId, contactId))
}
