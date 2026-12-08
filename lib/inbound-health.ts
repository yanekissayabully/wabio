import { db } from '@/lib/db'
import { getState, setState, clearState } from '@/lib/system-state'
import { mailPlatformTeam } from '@/lib/platform-mail'

// Мониторинг «сообщения доходят». Самая дорогая для клиента поломка — тихая: Meta перестала слать вебхуки,
// токен номера протух, обработка падает — а менеджер просто думает, что клиенты не пишут. Проверяем:
//  1) вебхуки от Meta вообще приходят (днём по Алматы на платформе их сотни в час);
//  2) обработка вебхуков не сыпется ошибками;
//  3) у каждого активного номера, где обычно есть входящие, они не пропали на несколько часов.
// Публичная /api/health отдаёт пункт 1 для внешнего мониторинга; cron /api/cron/frequent шлёт письмо команде.

const ALMATY_OFFSET_H = 5
const STALE_WEBHOOK_MIN = 20 // днём без единого вебхука дольше — тревога
const ERROR_WINDOW_MIN = 30
const ERROR_THRESHOLD = 20
const SILENT_ACCOUNT_H = 6
const BUSY_ACCOUNT_WEEKLY = 50 // номер считаем «живым», если за неделю у него столько входящих
const REPEAT_ALERT_MS = 3 * 3600e3
const ALERT_KEY = 'health.alert'
const ACCOUNTS_CHECKED_KEY = 'health.accountsCheckedAt'

export function almatyHour(d = new Date()) {
  return (d.getUTCHours() + ALMATY_OFFSET_H) % 24
}

// Днём (9:00–23:00 по Алматы) трафик на платформе постоянный; ночью тишина — норма, не тревожим.
export function isBusinessHours(d = new Date()) {
  const h = almatyHour(d)
  return h >= 9 && h < 23
}

export async function webhookFreshness(now = new Date()) {
  const last = await db.webhookEvent.findFirst({ orderBy: { createdAt: 'desc' }, select: { createdAt: true } })
  const minutesAgo = last ? Math.round((now.getTime() - last.createdAt.getTime()) / 60000) : null
  const stale = isBusinessHours(now) && (minutesAgo === null || minutesAgo > STALE_WEBHOOK_MIN)
  return { lastAt: last?.createdAt ?? null, minutesAgo, stale }
}

type Problem = { key: string; text: string }

async function silentAccounts(now: Date): Promise<Problem[]> {
  const weekAgo = new Date(now.getTime() - 7 * 864e5)
  const silentSince = new Date(now.getTime() - SILENT_ACCOUNT_H * 3600e3)
  const rows = await db.message.groupBy({
    by: ['whatsappAccountId'],
    where: { createdAt: { gt: weekAgo }, direction: 'INBOUND', whatsappAccountId: { not: null } },
    _count: { _all: true },
    _max: { createdAt: true },
  })
  const silent = rows.filter((r) => r._count._all >= BUSY_ACCOUNT_WEEKLY && r._max.createdAt && r._max.createdAt < silentSince)
  if (!silent.length) return []
  const accounts = await db.whatsAppAccount.findMany({
    where: { id: { in: silent.map((r) => r.whatsappAccountId!) }, status: 'ACTIVE' },
    select: { id: true, displayPhoneNumber: true, company: { select: { name: true } } },
  })
  return accounts.map((a) => {
    const r = silent.find((s) => s.whatsappAccountId === a.id)!
    const h = Math.round((now.getTime() - r._max.createdAt!.getTime()) / 3600e3)
    return { key: `silent:${a.id}`, text: `Номер ${a.displayPhoneNumber ?? a.id} (${a.company.name}): нет входящих ${h} ч, хотя за неделю было ${r._count._all}. Проверьте подключение номера и токен.` }
  })
}

export async function checkInboundHealth(now = new Date()) {
  const problems: Problem[] = []

  const hook = await webhookFreshness(now)
  if (hook.stale) {
    problems.push({ key: 'webhooks', text: hook.minutesAgo === null ? 'Вебхуков от Meta нет совсем.' : `Вебхуков от Meta нет ${hook.minutesAgo} мин (днём их сотни в час). Проверьте подписку приложения и что сайт отвечает.` })
  }

  const errors = await db.webhookEvent.count({ where: { createdAt: { gt: new Date(now.getTime() - ERROR_WINDOW_MIN * 60000) }, error: { not: null } } })
  if (errors >= ERROR_THRESHOLD) problems.push({ key: 'errors', text: `За ${ERROR_WINDOW_MIN} мин ${errors} вебхуков упали с ошибкой при обработке — сообщения могут не попадать в чаты. Смотрите логи Vercel.` })

  // Молчащие номера проверяем раз в час и только днём; найденное держим до следующей проверки.
  if (isBusinessHours(now)) {
    const checkedAt = await getState(ACCOUNTS_CHECKED_KEY)
    let silent: Problem[]
    if (!checkedAt || now.getTime() - new Date(checkedAt.split('|')[0]).getTime() > 3600e3) {
      silent = await silentAccounts(now)
      await setState(ACCOUNTS_CHECKED_KEY, `${now.toISOString()}|${JSON.stringify(silent)}`)
    } else {
      silent = JSON.parse(checkedAt.split('|').slice(1).join('|') || '[]')
    }
    problems.push(...silent)
  }

  const alert = await notify(problems, now)
  return { ok: problems.length === 0, problems, webhook: hook, alert }
}

// Письмо: при новой проблеме сразу, при той же — не чаще раза в 3 часа, и одно письмо «всё восстановилось».
async function notify(problems: Problem[], now: Date) {
  const prevRaw = await getState(ALERT_KEY)
  const prev: { keys: string[]; sentAt: string } | null = prevRaw ? JSON.parse(prevRaw) : null
  const keys = problems.map((p) => p.key).sort()

  if (!problems.length) {
    if (!prev) return null
    await mailPlatformTeam(['OWNER', 'ADMIN', 'DEVELOPER'], 'Wabio: входящие снова в норме', 'Проблемы из прошлого письма больше не наблюдаются: вебхуки приходят, ошибок обработки нет.')
    await clearState(ALERT_KEY)
    return 'recovered'
  }

  const isNew = !prev || keys.some((k) => !prev.keys.includes(k))
  const due = !prev || now.getTime() - new Date(prev.sentAt).getTime() > REPEAT_ALERT_MS
  if (!isNew && !due) return 'suppressed'
  const text = `Мониторинг Wabio нашёл проблемы со входящими:\n\n${problems.map((p) => `• ${p.text}`).join('\n')}\n\nПроверка повторяется каждые 10 минут; когда всё восстановится, придёт отдельное письмо.`
  // Не ушло письмо — не запоминаем, попробуем на следующей проверке.
  if (!(await mailPlatformTeam(['OWNER', 'ADMIN', 'DEVELOPER'], 'Wabio: тревога — проблемы со входящими сообщениями', text))) return 'mail_failed'
  await setState(ALERT_KEY, JSON.stringify({ keys, sentAt: now.toISOString() }))
  return 'sent'
}
