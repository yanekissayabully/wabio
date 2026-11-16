import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'

export const runtime = 'nodejs'

// GET ?q=...: id контактов, в чьей переписке встречается текст (поиск в инбоксе по тексту сообщений).
// Раньше поиск шёл по всем сообщениям, загруженным в браузер; теперь сообщений в браузере мало,
// и поиск выполняет сервер. Агенту не показываем диалоги, которые ему не видны (чужие по сделке).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const q = (new URL(req.url).searchParams.get('q') ?? '').trim()
  if (q.length < 2) return Response.json({ contactIds: [] })

  const rows = await db.message.findMany({
    where: { companyId: user.companyId, body: { contains: q, mode: 'insensitive' } },
    select: { contactId: true },
    distinct: ['contactId'],
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
  let ids = rows.map((r) => r.contactId)

  if (user.role === 'AGENT' && ids.length > 0) {
    const deals = await db.deal.findMany({
      where: { contactId: { in: ids }, pipelineStage: { isWon: false, isLost: false } },
      orderBy: { updatedAt: 'desc' },
      select: { contactId: true, assigneeId: true },
    })
    const first = new Map<string, string | null>()
    for (const d of deals) if (!first.has(d.contactId)) first.set(d.contactId, d.assigneeId)
    ids = ids.filter((id) => !first.get(id) || first.get(id) === user.id)
  }
  return Response.json({ contactIds: ids })
}
