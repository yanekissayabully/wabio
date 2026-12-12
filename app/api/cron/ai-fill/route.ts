import { NextRequest } from 'next/server'
import { runAutoFill } from '@/lib/ai-fill'

export const runtime = 'nodejs'
export const maxDuration = 60

// Раз в 10 минут (vercel.json → crons): автозаполнение карточек по переписке у компаний, где оно включено.
// Vercel сам добавляет заголовок Authorization: Bearer $CRON_SECRET.
export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  const result = await runAutoFill({ budgetMs: 50_000 }).catch((e) => {
    console.error('ai autofill run failed:', e)
    return { error: String(e) }
  })
  return Response.json(result)
}
