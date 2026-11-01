import { NextRequest } from 'next/server'
import { runPaymentChecks, runNpsRequests, runReengagement, runAutoCloseInactiveChats } from '@/lib/automation'
import { runAllNoReplyAutomations } from '@/lib/automations-engine'
import { runAllNoReplyFlows } from '@/lib/flows-engine'
import { purgeDueAccounts } from '@/lib/account-deletion'

export const runtime = 'nodejs'
export const maxDuration = 30

// Раз в сутки (см. vercel.json → crons) — Vercel сам добавляет заголовок
// Authorization: Bearer $CRON_SECRET при вызове по расписанию.
export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }

  const [paymentChecks, npsRequests, reengagement, autoClosed, noReplyAutomations, noReplyFlows, purgedAccounts] = await Promise.all([
    runPaymentChecks(),
    runNpsRequests(),
    runReengagement(),
    runAutoCloseInactiveChats(),
    runAllNoReplyAutomations(),
    runAllNoReplyFlows(),
    purgeDueAccounts().catch((e) => {
      console.error('purgeDueAccounts failed:', e)
      return { error: String(e) }
    }),
  ])

  return Response.json({ ok: true, paymentChecks, npsRequests, reengagement, autoClosed, noReplyAutomations, noReplyFlows, purgedAccounts, ranAt: new Date().toISOString() })
}
