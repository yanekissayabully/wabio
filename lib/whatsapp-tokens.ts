import { db } from '@/lib/db'

// Токены WhatsApp-номеров, подключённых через конфигурацию "с маркером на 60 дней", истекают.
// Meta позволяет обменять такой токен на бессрочный (fb_exchange_token, проверено на тестовом номере):
// делаем это автоматически — раз в сутки (cron) для токенов, у которых осталось меньше REFRESH_WITHIN_DAYS,
// и по запросу администратора платформы (force — для всех сразу).
//
// Безопасность: новый токен сохраняем только после того, как (1) Meta подтвердила, что он валиден,
// (2) он реально работает (запрос данных номера с ним проходит), (3) срок у него дальше прежнего.
// Токены в результат не попадают.
const GRAPH = 'https://graph.facebook.com/v21.0'
export const REFRESH_WITHIN_DAYS = 20

export type RefreshResult = {
  company: string
  displayPhoneNumber: string | null
  outcome: 'refreshed' | 'never-expires' | 'not-due' | 'invalid-token' | 'no-gain' | 'failed'
  daysLeft?: number | null
  newExpiresAt?: string
  error?: string
}

async function get(url: string, token?: string) {
  try {
    const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : undefined, signal: AbortSignal.timeout(10000) })
    return { status: res.status, body: await res.json().catch(() => null) }
  } catch (e) {
    return { status: 0, body: { error: { message: String(e) } } }
  }
}

export async function refreshWhatsAppTokens(opts: { force?: boolean; onlyCompany?: string } = {}): Promise<{ results: RefreshResult[] } | { error: string }> {
  const appId = process.env.META_APP_ID
  const appSecret = process.env.META_APP_SECRET
  if (!appId || !appSecret) return { error: 'META_APP_ID / META_APP_SECRET не заданы' }
  const appToken = `${appId}|${appSecret}`
  const debug = (token: string) => get(`${GRAPH}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appToken)}`)

  const accounts = await db.whatsAppAccount.findMany({
    where: { accessToken: { not: null }, ...(opts.onlyCompany ? { company: { name: opts.onlyCompany } } : {}) },
    include: { company: { select: { name: true } } },
    orderBy: { createdAt: 'asc' },
  })

  const results: RefreshResult[] = []
  for (const a of accounts) {
    const base = { company: a.company.name, displayPhoneNumber: a.displayPhoneNumber }
    const token = a.accessToken as string
    try {
      const d = (await debug(token)).body?.data
      if (!d?.is_valid) {
        results.push({ ...base, outcome: 'invalid-token', error: d?.error?.message })
        continue
      }
      if (!d.expires_at) {
        results.push({ ...base, outcome: 'never-expires' })
        continue
      }
      const expiresAt = d.expires_at * 1000
      const daysLeft = Math.floor((expiresAt - Date.now()) / 86400000)
      if (!opts.force && daysLeft > REFRESH_WITHIN_DAYS) {
        results.push({ ...base, outcome: 'not-due', daysLeft })
        continue
      }

      const ex = await get(`${GRAPH}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&fb_exchange_token=${encodeURIComponent(token)}`)
      const newToken: string | undefined = ex.body?.access_token
      if (!newToken) {
        results.push({ ...base, outcome: 'failed', daysLeft, error: ex.body?.error?.message ?? `HTTP ${ex.status}` })
        continue
      }
      const nd = (await debug(newToken)).body?.data
      const newExpires: number | null = nd?.expires_at ? nd.expires_at * 1000 : null // null = бессрочный
      if (!nd?.is_valid) {
        results.push({ ...base, outcome: 'failed', daysLeft, error: 'Meta вернула невалидный токен' })
        continue
      }
      // Новый токен должен быть бессрочным или жить дольше прежнего.
      if (newExpires !== null && newExpires <= expiresAt) {
        results.push({ ...base, outcome: 'no-gain', daysLeft })
        continue
      }
      // Токен должен реально работать с этим номером — иначе не подменяем рабочий нерабочим.
      const works = await get(`${GRAPH}/${a.phoneNumberId}?fields=display_phone_number`, newToken)
      if (works.status !== 200) {
        results.push({ ...base, outcome: 'failed', daysLeft, error: `Новый токен не прошёл проверку (HTTP ${works.status})` })
        continue
      }

      await db.whatsAppAccount.update({ where: { id: a.id }, data: { accessToken: newToken, ...(a.status === 'ERROR' ? { status: 'ACTIVE' } : {}) } })
      results.push({ ...base, outcome: 'refreshed', daysLeft, newExpiresAt: newExpires ? new Date(newExpires).toISOString() : 'never' })
    } catch (e) {
      results.push({ ...base, outcome: 'failed', error: String(e) })
    }
  }
  return { results }
}
