import { NextRequest } from 'next/server'
import { archivePendingMedia } from '@/lib/media-archive'
import { checkInboundHealth } from '@/lib/inbound-health'

export const runtime = 'nodejs'
export const maxDuration = 60

// Раз в 10 минут (vercel.json → crons): копия вложений в наше хранилище и проверка, что входящие доходят.
// Vercel сам добавляет заголовок Authorization: Bearer $CRON_SECRET.
export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  const health = await checkInboundHealth().catch((e) => {
    console.error('inbound health failed:', e)
    return { error: String(e) }
  })
  const media = await archivePendingMedia({ budgetMs: 45_000 }).catch((e) => {
    console.error('media archive failed:', e)
    return { error: String(e) }
  })
  return Response.json({ health, media })
}
