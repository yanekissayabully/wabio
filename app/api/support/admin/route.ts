import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

async function requirePlatformUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.platformUser.findUnique({ where: { email: session.user.email } })
}

// GET: список всех тредов поддержки по всем компаниям — для /admin. Сортировка
// по последнему сообщению, как в клиентском инбоксе WhatsApp.
export async function GET() {
  const platformUser = await requirePlatformUser()
  if (!platformUser) return Response.json({ error: 'forbidden' }, { status: 403 })

  const threads = await db.supportThread.findMany({
    orderBy: { lastMessageAt: 'desc' },
    include: {
      company: { select: { id: true, name: true } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  })

  return Response.json({
    threads: threads.map((th) => ({
      companyId: th.companyId,
      companyName: th.company.name,
      lastMessageAt: th.lastMessageAt.toISOString(),
      lastMessagePreview: th.messages[0]?.body.slice(0, 140) ?? '',
      unread: th.messages[0] && !th.messages[0].fromSupport && th.messages[0].createdAt > th.supportReadAt,
    })),
  })
}
