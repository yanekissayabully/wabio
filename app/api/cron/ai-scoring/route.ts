import { NextRequest } from 'next/server'
import { scoreYesterday } from '@/lib/ai-scoring'

export const runtime = 'nodejs'
export const maxDuration = 300

// Раз в сутки (vercel.json → crons): AI оценивает вчерашние диалоги менеджеров (lib/ai-scoring.ts).
export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return Response.json({ error: 'unauthorized' }, { status: 401 })
  return Response.json({ ok: true, ...(await scoreYesterday()), ranAt: new Date().toISOString() })
}
