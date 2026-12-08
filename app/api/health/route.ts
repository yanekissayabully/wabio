import { webhookFreshness } from '@/lib/inbound-health'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Для внешнего мониторинга (UptimeRobot и т.п.): 200 — сайт и база живы, вебхуки Meta приходят;
// 503 — днём (по Алматы) вебхуков нет дольше 20 минут или база не отвечает. Никаких данных клиентов не отдаёт.
export async function GET() {
  try {
    const hook = await webhookFreshness()
    const body = { ok: !hook.stale, webhookMinutesAgo: hook.minutesAgo }
    return Response.json(body, { status: hook.stale ? 503 : 200, headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ ok: false, error: 'db_unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
