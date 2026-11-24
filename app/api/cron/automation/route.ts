import { NextRequest } from 'next/server'
import { runPaymentChecks, runNpsRequests, runReengagement, runAutoCloseInactiveChats } from '@/lib/automation'
import { runAllNoReplyAutomations, runAllStuckAutomations } from '@/lib/automations-engine'
import { syncAllKaspiShops } from '@/lib/kaspi-shop'
import { runAllNoReplyFlows } from '@/lib/flows-engine'
import { purgeDueAccounts } from '@/lib/account-deletion'
import { refreshExpiringTokens } from '@/lib/instagram'
import { refreshWhatsAppTokens } from '@/lib/whatsapp-tokens'
import { demoCredentials, resetDemo } from '@/lib/demo'
import { db } from '@/lib/db'

export const runtime = 'nodejs'
export const maxDuration = 30

// Раз в сутки (см. vercel.json → crons) — Vercel сам добавляет заголовок
// Authorization: Bearer $CRON_SECRET при вызове по расписанию.
export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const [paymentChecks, npsRequests, reengagement, autoClosed, noReplyAutomations, noReplyFlows, purgedAccounts, instagramTokens, whatsappTokens, demo, purgedWebhookEvents] = await Promise.all([
    runPaymentChecks(),
    runNpsRequests(),
    runReengagement(),
    runAutoCloseInactiveChats(),
    runAllNoReplyAutomations().then(async (n) => n + (await runAllStuckAutomations()) + (await syncAllKaspiShops().catch(() => 0))),
    runAllNoReplyFlows(),
    purgeDueAccounts().catch((e) => {
      console.error('purgeDueAccounts failed:', e)
      return { error: String(e) }
    }),
    refreshExpiringTokens(), // продлевает токены Instagram, которым осталось меньше 10 дней
    // токены WhatsApp с истекающим сроком (меньше 20 дней) обмениваем на бессрочные
    refreshWhatsAppTokens().catch((e) => {
      console.error('refreshWhatsAppTokens failed:', e)
      return { error: String(e) }
    }),
    // публичное демо раз в сутки возвращается к исходным данным
    demoCredentials()
      ? resetDemo().catch((e) => {
          console.error('resetDemo failed:', e)
          return { error: String(e) }
        })
      : Promise.resolve(null),
    // сырой журнал вебхуков Meta хранится 30 дней: дальше он только занимает место в базе
    db.webhookEvent
      .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 30 * 86_400_000) } } })
      .then((r) => r.count)
      .catch((e) => {
        console.error('purge webhook events failed:', e)
        return { error: String(e) }
      }),
  ])

  return Response.json({ ok: true, paymentChecks, npsRequests, reengagement, autoClosed, noReplyAutomations, noReplyFlows, purgedAccounts, instagramTokens, whatsappTokens, demo, purgedWebhookEvents, ranAt: new Date().toISOString() })
}
