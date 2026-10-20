import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireMobileUser } from '@/lib/auth/bearer'

export const runtime = 'nodejs'

// Короткое превью последнего сообщения для списка чатов — не весь текст,
// и не "фото" без контекста, а что-то, что можно прочитать одной строкой.
function preview(m: { type: string; body: string | null } | undefined): string {
  if (!m) return ''
  if (m.type === 'text') return m.body ?? ''
  const labels: Record<string, string> = { image: '📷 Фото', video: '🎥 Видео', audio: '🎤 Голосовое', document: '📄 Файл' }
  return labels[m.type] ?? m.type
}

// GET: список чатов компании с превью последнего сообщения — лёгкая версия
// того, что отдаёт app/inbox/page.tsx веб-версии (та грузит всю историю
// сразу, это оправдано для серверной страницы, но слишком тяжело для
// мобильной сети). Права доступа те же: AGENT видит только свои и ещё
// не разобранные чаты.
export async function GET(req: NextRequest) {
  const dbUser = await requireMobileUser(req)
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const [contactsRaw, openDeals] = await Promise.all([
    db.contact.findMany({
      where: { companyId: dbUser.companyId },
      orderBy: { lastMessageAt: 'desc' },
      select: {
        id: true,
        name: true,
        waId: true,
        lastMessageAt: true,
        messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { type: true, body: true, direction: true } },
      },
    }),
    db.deal.findMany({
      where: { companyId: dbUser.companyId, pipelineStage: { isWon: false, isLost: false } },
      select: { contactId: true, assigneeId: true },
    }),
  ])

  const dealByContact = new Map<string, { assigneeId: string | null }>()
  for (const deal of openDeals) if (!dealByContact.has(deal.contactId)) dealByContact.set(deal.contactId, deal)

  const contacts =
    dbUser.role === 'AGENT'
      ? contactsRaw.filter((c) => {
          const deal = dealByContact.get(c.id)
          return !deal || !deal.assigneeId || deal.assigneeId === dbUser.id
        })
      : contactsRaw

  return Response.json({
    chats: contacts.map((c) => ({
      contactId: c.id,
      name: c.name,
      waId: c.waId,
      lastMessageAt: c.lastMessageAt,
      preview: preview(c.messages[0]),
      lastDirection: c.messages[0]?.direction ?? null,
    })),
  })
}
