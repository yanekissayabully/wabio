import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { latestInsight, scoringReport } from '@/lib/ai-scoring'

export const runtime = 'nodejs'

// GET ?days=7|30: оценки диалогов по менеджерам и худшие диалоги (владелец и админ).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const days = Number(new URL(req.url).searchParams.get('days')) === 30 ? 30 : 7
  const [report, insight] = await Promise.all([scoringReport(user.companyId, days), latestInsight(user.companyId)])
  return Response.json({ ...report, insight })
}
