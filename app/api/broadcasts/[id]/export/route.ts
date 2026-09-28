import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { csvResponse } from '@/lib/csv'

export const runtime = 'nodejs'

const RECIPIENT_STATUS_LABEL: Record<string, string> = { SENT: 'Отправлено', SKIPPED: 'Пропущено', FAILED: 'Ошибка отправки' }
const MESSAGE_STATUS_LABEL: Record<string, string> = { sent: 'Отправлено', delivered: 'Доставлено', read: 'Прочитано', failed: 'Не доставлено' }

// GET: выгрузка отчёта по одной рассылке в CSV — кто получил, статус
// доставки/прочтения (живой, с самого сообщения) и текст ошибки, если была.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const broadcast = await db.broadcast.findUnique({
    where: { id },
    include: {
      template: { select: { displayName: true, name: true } },
      recipients: {
        include: {
          contact: { select: { name: true, waId: true } },
          message: { select: { status: true, error: true } },
        },
      },
    },
  })
  if (!broadcast || broadcast.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const rows = [
    ['Контакт', 'Телефон', 'Статус отправки', 'Статус сообщения', 'Ошибка'],
    ...broadcast.recipients.map((r) => [
      r.contact.name ?? '',
      r.contact.waId,
      RECIPIENT_STATUS_LABEL[r.status] ?? r.status,
      r.message?.status ? (MESSAGE_STATUS_LABEL[r.message.status] ?? r.message.status) : '',
      r.error || r.message?.error || '',
    ]),
  ]

  const templateName = broadcast.template.displayName || broadcast.template.name
  return csvResponse(`wabio-broadcast-${templateName}-${broadcast.createdAt.toISOString().slice(0, 10)}.csv`, rows)
}
