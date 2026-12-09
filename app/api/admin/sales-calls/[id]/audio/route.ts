import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { callErrorResponse, requirePlatformUser, transcribeChunk, type Speaker } from '@/lib/sales-call'

export const runtime = 'nodejs'
export const maxDuration = 60

// POST (multipart): кусок записи созвона → расшифровка. Поля: file, speaker (client|team), offsetMs, seconds.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  const call = await db.salesCall.findUnique({ where: { id }, select: { status: true } })
  if (!call) return Response.json({ error: 'not_found' }, { status: 404 })
  if (call.status !== 'live') return Response.json({ error: 'not_live', message: 'Созвон уже завершён' }, { status: 409 })

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!form || !(file instanceof Blob) || file.size === 0) return Response.json({ error: 'no_file' }, { status: 400 })
  const speaker = form.get('speaker') === 'client' ? 'client' : 'team'
  const offsetMs = Math.max(0, Math.min(24 * 3600_000, Math.round(Number(form.get('offsetMs')) || 0)))
  const seconds = Math.max(1, Math.min(120, Number(form.get('seconds')) || 20))
  try {
    const chunk = await transcribeChunk(id, Buffer.from(await file.arrayBuffer()), file.type, speaker as Speaker, offsetMs, seconds)
    return Response.json({ chunk: chunk ? { id: chunk.id, offsetMs: chunk.offsetMs, speaker: chunk.speaker, text: chunk.text } : null })
  } catch (e) {
    return callErrorResponse(e)
  }
}
