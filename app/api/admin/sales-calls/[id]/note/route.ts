import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requirePlatformUser } from '@/lib/sales-call'

export const runtime = 'nodejs'

// POST {text, offsetMs}: заметка менеджера в ход разговора — например, то, что клиент прислал в чат Meet,
// или весь созвон текстом, если звук записать не вышло. AI разбирает её вместе с репликами.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  const body = await req.json().catch(() => null)
  const text = String(body?.text ?? '').trim().slice(0, 20_000)
  if (!text) return Response.json({ error: 'empty' }, { status: 400 })
  if (!(await db.salesCall.findUnique({ where: { id }, select: { id: true } }))) return Response.json({ error: 'not_found' }, { status: 404 })
  const offsetMs = Math.max(0, Math.round(Number(body?.offsetMs) || 0))
  const chunk = await db.salesCallChunk.create({ data: { callId: id, speaker: 'note', offsetMs, text } })
  return Response.json({ chunk: { id: chunk.id, offsetMs: chunk.offsetMs, speaker: chunk.speaker, text: chunk.text } })
}
