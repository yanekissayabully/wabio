import { auth } from '@/lib/auth/server'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

// DELETE: отключить Instagram-аккаунт. Переписка остаётся (запись не удаляем,
// иначе каскадом пропадёт история) — аккаунт получает статус DISCONNECTED, новые
// сообщения перестают приниматься. Повторное подключение вернёт его в ACTIVE.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const user = await db.user.findUnique({ where: { email: session.user.email } })
  if (!user || (user.role !== 'OWNER' && user.role !== 'ADMIN')) return Response.json({ error: 'forbidden' }, { status: 403 })

  const account = await db.instagramAccount.findUnique({ where: { id } })
  if (!account || account.companyId !== user.companyId) return Response.json({ error: 'not_found' }, { status: 404 })

  // Отписываемся у Instagram, но не зависим от успеха — главное, что мы больше не принимаем.
  try {
    await fetch(`https://graph.instagram.com/${process.env.INSTAGRAM_GRAPH_VERSION || 'v27.0'}/${account.igUserId}/subscribed_apps`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${account.accessToken}` },
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    // не критично
  }
  await db.instagramAccount.update({ where: { id }, data: { status: 'DISCONNECTED' } })
  return Response.json({ ok: true })
}
