import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { chatRows } from '@/lib/chat-list'
import { normalizeWaId } from '@/lib/phone'

export const runtime = 'nodejs'

// GET ?q=...: поиск чатов на сервере — по имени, нику, номеру телефона и тексту сообщений. В браузере загружена
// только часть чатов (lib/chat-list.ts), поэтому возвращаем и id, и готовые строки списка — найденные старые чаты
// сразу появляются в инбоксе. Агенту чужие диалоги не возвращаются (фильтр внутри chatRows).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const q = (new URL(req.url).searchParams.get('q') ?? '').trim()
  if (q.length < 2) return Response.json({ contactIds: [], rows: [] })

  const digits = q.replace(/\D/g, '')
  const [byContact, byMessage] = await Promise.all([
    db.contact.findMany({
      where: {
        companyId: user.companyId,
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { username: { contains: q.replace(/^@/, ''), mode: 'insensitive' } },
          ...(digits.length >= 4 ? [{ waId: { contains: digits.length >= 10 ? normalizeWaId(digits) : digits } }] : []),
        ],
      },
      orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
      select: { id: true },
      take: 50,
    }),
    db.message.findMany({
      where: { companyId: user.companyId, body: { contains: q, mode: 'insensitive' } },
      select: { contactId: true },
      distinct: ['contactId'],
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ])
  const ids = [...new Set([...byContact.map((c) => c.id), ...byMessage.map((m) => m.contactId)])].slice(0, 80)
  const fallback = (await db.whatsAppAccount.findFirst({ where: { companyId: user.companyId }, orderBy: { createdAt: 'asc' }, select: { id: true } }))?.id
  const rows = await chatRows(user, ids, { fallbackWhatsappAccountId: fallback })
  return Response.json({ contactIds: rows.map((r) => r.id), rows })
}
