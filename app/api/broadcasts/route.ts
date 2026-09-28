import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { CACHE_SHORT_HEADERS } from '@/lib/cache'

export const runtime = 'nodejs'

// GET: список рассылок компании — история для отчёта (кто когда что разослал).
// Статистика по каждой строке — агрегат по BroadcastRecipient и статусу
// связанного Message (доставлено/прочитано читаются с самого сообщения,
// обновляется вебхуком — отдельно не дублируем).
export async function GET() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const broadcasts = await db.broadcast.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      template: { select: { displayName: true, name: true } },
      createdBy: { select: { name: true, email: true } },
      recipients: { select: { status: true, message: { select: { status: true } } } },
    },
  })

  const list = broadcasts.map((b) => {
    const total = b.recipients.length
    const sent = b.recipients.filter((r) => r.status === 'SENT').length
    const skipped = b.recipients.filter((r) => r.status === 'SKIPPED').length
    const failed = b.recipients.filter((r) => r.status === 'FAILED').length
    const delivered = b.recipients.filter((r) => r.message?.status === 'delivered' || r.message?.status === 'read').length
    const read = b.recipients.filter((r) => r.message?.status === 'read').length
    return {
      id: b.id,
      createdAt: b.createdAt,
      templateName: b.template.displayName || b.template.name,
      createdByName: b.createdBy?.name || b.createdBy?.email || null,
      total, sent, skipped, failed, delivered, read,
    }
  })

  return Response.json({ broadcasts: list }, { headers: CACHE_SHORT_HEADERS })
}
