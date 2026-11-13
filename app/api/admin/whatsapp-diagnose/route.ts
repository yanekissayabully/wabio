import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'
export const maxDuration = 60

const GRAPH = 'https://graph.facebook.com/v21.0'

async function requirePlatformAdmin() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.platformUser.findUnique({ where: { email: session.user.email } })
}

async function get(url: string, token?: string) {
  try {
    const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : undefined, signal: AbortSignal.timeout(10000) })
    const body = await res.json().catch(() => null)
    return { httpStatus: res.status, body }
  } catch (e) {
    return { httpStatus: null, body: { error: String(e) } }
  }
}

// GET: диагностика подключений WhatsApp по ВСЕМ компаниям — только для администратора платформы.
// По каждому номеру: жив ли токен, какие права ему реально выданы (debug_token), подписано ли
// наше приложение на вебхуки этого WABA, статус номера. Плюс уровень приложения: какие поля
// вебхука WhatsApp подписаны (нужны history, smb_message_echoes, smb_app_state_sync для coexistence).
// Токены в ответ НЕ попадают.
export async function GET(req: Request) {
  const admin = await requirePlatformAdmin()
  if (!admin) return Response.json({ error: 'forbidden' }, { status: 403 })

  const appId = process.env.META_APP_ID
  const appSecret = process.env.META_APP_SECRET
  if (!appId || !appSecret) return Response.json({ error: 'META_APP_ID / META_APP_SECRET не заданы' }, { status: 500 })
  const appToken = `${appId}|${appSecret}`
  // ?probeRefresh=<название компании> — для токена ЭТОЙ компании с истекающим сроком пробуем продлить его у Meta
  // (fb_exchange_token) и показываем, получилось ли и до какой даты. Ничего НЕ сохраняем и не меняем: новый токен
  // только проверяется и отбрасывается. Только по одной названной компании (используйте тестовую), чтобы не
  // рисковать клиентскими номерами, если Meta при этом заменит токен.
  const probeRefresh = new URL(req.url).searchParams.get('probeRefresh')

  const subscriptions = await get(`${GRAPH}/${appId}/subscriptions?access_token=${encodeURIComponent(appToken)}`)
  const appInfo = await get(`${GRAPH}/${appId}?fields=name,link&access_token=${encodeURIComponent(appToken)}`)

  const accounts = await db.whatsAppAccount.findMany({
    include: { company: { select: { name: true } } },
    orderBy: { createdAt: 'asc' },
  })

  const results = await Promise.all(
    accounts.map(async (a) => {
      const base = {
        company: a.company.name,
        displayPhoneNumber: a.displayPhoneNumber,
        wabaId: a.wabaId,
        dbStatus: a.status,
        isCoexistence: a.isCoexistence,
        connectedAt: a.createdAt,
      }
      if (!a.accessToken) return { ...base, error: 'no_access_token' }
      const [debug, subscribed, phone] = await Promise.all([
        get(`${GRAPH}/debug_token?input_token=${encodeURIComponent(a.accessToken)}&access_token=${encodeURIComponent(appToken)}`),
        get(`${GRAPH}/${a.wabaId}/subscribed_apps`, a.accessToken),
        get(`${GRAPH}/${a.phoneNumberId}?fields=display_phone_number,status,platform_type,quality_rating,throughput`, a.accessToken),
      ])
      const d = debug.body?.data
      let refreshProbe: unknown = undefined
      if (probeRefresh && a.company.name === probeRefresh && d?.expires_at) {
        const ex = await get(`${GRAPH}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&fb_exchange_token=${encodeURIComponent(a.accessToken)}`)
        const newToken: string | undefined = ex.body?.access_token
        if (newToken) {
          const again = await get(`${GRAPH}/debug_token?input_token=${encodeURIComponent(newToken)}&access_token=${encodeURIComponent(appToken)}`)
          refreshProbe = { ok: true, sameTokenReturned: newToken === a.accessToken, newExpiresAt: again.body?.data?.expires_at ? new Date(again.body.data.expires_at * 1000) : 'never', newIsValid: again.body?.data?.is_valid, expiresInSeconds: ex.body?.expires_in }
        } else {
          refreshProbe = { ok: false, httpStatus: ex.httpStatus, error: ex.body?.error?.message }
        }
      }
      return {
        ...base,
        ...(refreshProbe !== undefined ? { refreshProbe } : {}),
        token: d
          ? {
              isValid: d.is_valid,
              type: d.type,
              appId: d.app_id,
              expiresAt: d.expires_at ? new Date(d.expires_at * 1000) : 'never',
              scopes: d.scopes,
              granularScopes: d.granular_scopes,
              error: d.error,
            }
          : { error: debug.body },
        subscribedApps: subscribed.httpStatus === 200 ? subscribed.body?.data?.map((x: any) => ({ id: x.id, name: x.name })) : { httpStatus: subscribed.httpStatus, error: subscribed.body?.error?.message },
        phone: phone.httpStatus === 200 ? phone.body : { httpStatus: phone.httpStatus, error: phone.body?.error?.message },
      }
    }),
  )

  return Response.json({
    app: appInfo.body,
    appWebhookSubscriptions: subscriptions.httpStatus === 200 ? subscriptions.body?.data : { httpStatus: subscriptions.httpStatus, error: subscriptions.body?.error?.message },
    accounts: results,
  })
}
