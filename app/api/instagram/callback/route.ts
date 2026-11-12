import { auth } from '@/lib/auth/server'
import { db } from '@/lib/db'
import { exchangeCode, getMe, instagramConfig, subscribeWebhooks, toLongLived, verifyState } from '@/lib/instagram'

export const runtime = 'nodejs'

// GET: возврат из Instagram после входа. Меняем code на долгий токен, узнаём
// аккаунт, подписываем вебхук и сохраняем за компанией. Любая ошибка — редирект
// в Настройки с кодом причины (панель Instagram показывает понятный текст).
export async function GET(req: Request) {
  const url = new URL(req.url)
  const back = (code: string) => Response.redirect(`${url.origin}/inbox?tab=settings&section=channels&instagram=${code}`)

  const cfg = instagramConfig()
  if (!cfg) return back('not_configured')
  if (url.searchParams.get('error')) return back('denied')

  const code = (url.searchParams.get('code') ?? '').replace(/#_$/, '')
  const stateData = verifyState(url.searchParams.get('state') ?? '', cfg.appSecret)
  if (!code || !stateData) return back('bad_state')

  // Возвращается тот же человек, что начал подключение, и всё ещё имеет права.
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.redirect(`${url.origin}/login`)
  const user = await db.user.findUnique({ where: { email: session.user.email } })
  if (!user || user.id !== stateData.userId || user.companyId !== stateData.companyId || (user.role !== 'OWNER' && user.role !== 'ADMIN')) {
    return back('forbidden')
  }

  const short = await exchangeCode(cfg, code)
  if (!short.ok) {
    console.error('instagram: code exchange failed:', short.error)
    return back('exchange_failed')
  }
  const long = await toLongLived(cfg, short.token)
  if (!long.ok) {
    console.error('instagram: long-lived token failed:', long.error)
    return back('exchange_failed')
  }
  const me = await getMe(long.token)
  if (!me.ok) {
    console.error('instagram: /me failed:', me.error)
    return back('exchange_failed')
  }

  // Аккаунт уже подключён к другой компании — не отдаём его.
  const existing = await db.instagramAccount.findUnique({ where: { igUserId: me.igUserId }, select: { companyId: true } })
  if (existing && existing.companyId !== user.companyId) return back('taken')

  const sub = await subscribeWebhooks(me.igUserId, long.token)
  if (!sub.ok) console.error('instagram: webhook subscribe failed:', sub.error)

  const tokenExpiresAt = new Date(Date.now() + long.expiresIn * 1000)
  // Без подписки сообщения не придут — не показываем "подключено", ставим ERROR.
  const status = sub.ok ? 'ACTIVE' : 'ERROR'
  await db.instagramAccount.upsert({
    where: { igUserId: me.igUserId },
    update: { username: me.username, accessToken: long.token, tokenExpiresAt, status },
    create: { companyId: user.companyId, igUserId: me.igUserId, username: me.username, accessToken: long.token, tokenExpiresAt, status },
  })
  return back(sub.ok ? 'connected' : 'subscribe_failed')
}
