import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

const ROLES = ['OWNER', 'ADMIN', 'AGENT']

// PATCH: сменить роль сотрудника — только владелец или админ компании.
// Иерархия: Владелец > Админ > Менеджер (AGENT в базе — историческое
// название поля, в интерфейсе везде подписано "Менеджер").
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden', message: 'Менять роли могут только владелец или администратор' }, { status: 403 })
  }
  if (userId === dbUser.id) {
    return Response.json({ error: 'forbidden', message: 'Нельзя изменить собственную роль — попросите другого владельца/админа' }, { status: 403 })
  }

  const target = await db.user.findUnique({ where: { id: userId } })
  if (!target || target.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const data: Record<string, unknown> = {}

  // isTeamLead ("РОП") — независимая от роли галочка, даёт точечные права
  // (например, создание шаблонов) без смены самой роли.
  if (typeof body?.isTeamLead === 'boolean') data.isTeamLead = body.isTeamLead

  if ('role' in (body ?? {})) {
    const nextRole = body.role
    if (!ROLES.includes(nextRole)) {
      return Response.json({ error: 'invalid_role' }, { status: 400 })
    }
    // Только владелец может назначать или снимать роль "Владелец".
    if ((nextRole === 'OWNER' || target.role === 'OWNER') && dbUser.role !== 'OWNER') {
      return Response.json({ error: 'forbidden', message: 'Роль «Владелец» может менять только владелец компании' }, { status: 403 })
    }
    // Нельзя оставить компанию без единственного владельца.
    if (target.role === 'OWNER' && nextRole !== 'OWNER') {
      const ownerCount = await db.user.count({ where: { companyId: dbUser.companyId, role: 'OWNER' } })
      if (ownerCount <= 1) {
        return Response.json({ error: 'last_owner', message: 'В компании должен остаться хотя бы один владелец' }, { status: 400 })
      }
    }
    data.role = nextRole
  }

  if (Object.keys(data).length === 0) return Response.json({ error: 'invalid_body' }, { status: 400 })

  const updated = await db.user.update({ where: { id: userId }, data })
  return Response.json({ ok: true, user: { id: updated.id, email: updated.email, name: updated.name, role: updated.role, isTeamLead: updated.isTeamLead } })
}
