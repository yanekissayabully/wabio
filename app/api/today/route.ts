import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { buildToday } from '@/lib/today'

export const runtime = 'nodejs'

// GET: «Кому написать сегодня» для текущего сотрудника (lib/today.ts).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  return Response.json(await buildToday(user))
}
