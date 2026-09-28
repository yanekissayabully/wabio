import { db } from '@/lib/db'

export const runtime = 'nodejs'

// GET: публичный эндпоинт — страница /team/signup?invite=... показывает,
// на какой email и с какой ролью приглашение, ещё до регистрации.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const invite = await db.platformInvite.findUnique({ where: { token } })
  if (!invite || invite.acceptedAt) {
    return Response.json({ error: 'invalid_invite' }, { status: 404 })
  }
  return Response.json({ email: invite.email, role: invite.role })
}
