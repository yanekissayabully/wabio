import { db } from '@/lib/db'

export const runtime = 'nodejs'

// GET: публичный эндпоинт — страница /signup?invite=... показывает,
// в какую компанию приглашают, ещё до регистрации.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const invite = await db.invite.findUnique({ where: { token }, include: { company: true } })
  if (!invite || invite.acceptedAt) {
    return Response.json({ error: 'invalid_invite' }, { status: 404 })
  }
  return Response.json({ companyName: invite.company.name, email: invite.email })
}
