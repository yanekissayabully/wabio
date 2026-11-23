import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { aiErrorResponse } from '@/lib/ai'
import { startGeneration } from '@/lib/mini-apps-ai'
import { checkRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

// POST { prompt }: AI меняет приложение по словам («добавь выбор филиала», «сделай кнопки синими»). Прошлая версия сохраняется.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  const body = await req.json().catch(() => null)
  if (typeof body?.prompt !== 'string') return Response.json({ error: 'invalid', message: 'Напишите, что изменить' }, { status: 400 })
  if (!(await checkRateLimit(`app-gen:${user.companyId}`, 30, 86_400_000))) {
    return Response.json({ error: 'rate_limited', message: 'На сегодня лимит сборок исчерпан (30 в сутки)' }, { status: 429 })
  }
  try {
    const job = await startGeneration({ companyId: user.companyId, userId: user.id, prompt: body.prompt, appId: id })
    return Response.json({ jobId: job.id })
  } catch (e) {
    return aiErrorResponse(e)
  }
}
