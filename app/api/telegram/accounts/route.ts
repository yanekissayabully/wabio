import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { getMe, newWebhookSecret, setWebhook } from '@/lib/telegram'

export const runtime = 'nodejs'

const SITE = process.env.SITE_URL || 'https://wabio.kz'

// POST { token }: подключить Telegram-бота компании. Токен проверяем у Telegram (getMe), создаём запись и
// ставим вебхук. Бот не может быть подключён к двум компаниям. Только владелец и админ.
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const user = await db.user.findUnique({ where: { email: session.user.email } })
  if (!user || (user.role !== 'OWNER' && user.role !== 'ADMIN')) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  // Формат токена BotFather: <число>:<строка>
  if (!/^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(token)) {
    return Response.json({ error: 'invalid_token', message: 'Это не похоже на токен бота. Он выглядит как 123456789:AA... — скопируйте его из @BotFather целиком.' }, { status: 400 })
  }

  const me = await getMe(token)
  if (!me.ok) return Response.json({ error: 'token_rejected', message: `Telegram не принял токен: ${me.error}` }, { status: 400 })

  const existing = await db.telegramAccount.findUnique({ where: { botId: me.botId } })
  if (existing && existing.companyId !== user.companyId) {
    return Response.json({ error: 'bot_taken', message: 'Этот бот уже подключён к другой компании в Wabio' }, { status: 409 })
  }

  const secret = newWebhookSecret()
  const account = existing
    ? await db.telegramAccount.update({ where: { id: existing.id }, data: { accessToken: token, webhookSecret: secret, username: me.username, status: 'ACTIVE' } })
    : await db.telegramAccount.create({ data: { companyId: user.companyId, botId: me.botId, username: me.username, accessToken: token, webhookSecret: secret } })

  const hook = await setWebhook(token, `${SITE}/api/webhook/telegram/${account.id}`, secret)
  if (!hook.ok) {
    // Без вебхука сообщения не придут — не оставляем "подключённый" бот. Новую запись убираем, старую отключаем.
    if (existing) await db.telegramAccount.update({ where: { id: account.id }, data: { status: 'ERROR' } })
    else await db.telegramAccount.delete({ where: { id: account.id } })
    return Response.json({ error: 'webhook_failed', message: `Не удалось включить приём сообщений: ${hook.error}` }, { status: 502 })
  }

  return Response.json({ ok: true, businessReady: me.canConnectToBusiness, account: { id: account.id, username: account.username, status: account.status } })
}
