import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { DELETION_GRACE_DAYS, deletionStatus, requestAccountDeletion } from '@/lib/account-deletion'

export const runtime = 'nodejs'

// GET: что произойдёт при удалении — интерфейс по этому показывает нужное
// подтверждение (email / название компании) или объясняет, что сначала нужно
// передать владение.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const status = await deletionStatus(user)
  return Response.json({ ...status, graceDays: DELETION_GRACE_DAYS })
}

// POST { confirm } — удалить свой аккаунт (см. lib/account-deletion.ts).
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null)
  const result = await requestAccountDeletion(user, typeof body?.confirm === 'string' ? body.confirm : '')
  if ('error' in result) return Response.json({ error: result.error, message: result.message }, { status: result.status })
  return Response.json({ ok: true, mode: result.mode, graceDays: DELETION_GRACE_DAYS })
}
