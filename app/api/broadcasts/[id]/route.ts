import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// GET: детальный отчёт по одной рассылке — "вот кто именно и что с ним
// случилось" (отправлено/пропущено/ошибка при отправке, и живой статус
// сообщения — доставлено/прочитано — у тех, кто реально получил).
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
      createdBy: { select: { name: true, email: true } },
      recipients: {
        include: {
          contact: { select: { id: true, name: true, waId: true } },
          message: { select: { status: true, error: true } },
        },
      },
    },
  })
  if (!broadcast || broadcast.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  return Response.json({
    broadcast: {
      id: broadcast.id,
      createdAt: broadcast.createdAt,
      templateName: broadcast.template.displayName || broadcast.template.name,
      createdByName: broadcast.createdBy?.name || broadcast.createdBy?.email || null,
      recipients: broadcast.recipients.map((r) => ({
        contact: r.contact,
        status: r.status,
        error: r.error,
        messageStatus: r.message?.status ?? null,
        messageError: r.message?.error ?? null,
      })),
    },
  })
}
