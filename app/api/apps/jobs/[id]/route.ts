import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { aiErrorResponse } from '@/lib/ai'
import { pollJob } from '@/lib/mini-apps-ai'

export const runtime = 'nodejs'

// GET: состояние фоновой сборки приложения (экран опрашивает раз в несколько секунд).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await params
  try {
    return Response.json(await pollJob(user.companyId, id))
  } catch (e) {
    return aiErrorResponse(e)
  }
}
