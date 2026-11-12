import { auth } from '@/lib/auth/server'
import { db } from '@/lib/db'
import { deleteWebhook } from '@/lib/telegram'

export const runtime = 'nodejs'

// DELETE: отключить Telegram-бота. Переписка остаётся (запись не удаляем, иначе каскадом пропадёт история) —
// бот получает статус DISCONNECTED, вебхук у Telegram снимается. Повторное подключение вернёт его в ACTIVE.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const user = await db.user.findUnique({ where: { email: session.user.email } })
  if (!user || (user.role !== 'OWNER' && user.role !== 'ADMIN')) return Response.json({ error: 'forbidden' }, { status: 403 })

  const account = await db.telegramAccount.findUnique({ where: { id } })
  if (!account || account.companyId !== user.companyId) return Response.json({ error: 'not_found' }, { status: 404 })

  await deleteWebhook(account.accessToken) // успех не обязателен — главное, что мы больше не принимаем
  await db.telegramAccount.update({ where: { id }, data: { status: 'DISCONNECTED' } })
  return Response.json({ ok: true })
}
