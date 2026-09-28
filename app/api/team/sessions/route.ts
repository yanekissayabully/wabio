import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// GET: последний IP/устройство входа каждого сотрудника компании — только
// владелец/админ. Neon Auth (Better-Auth) уже сам пишет ipAddress/userAgent
// в neon_auth.session на каждый вход — эти данные никогда раньше не
// выводились в интерфейс, здесь просто читаем их через сырой SQL (наша
// Prisma-схема не покрывает схему neon_auth, это отдельный auth-провайдер).
export async function GET() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const team = await db.user.findMany({ where: { companyId: dbUser.companyId }, select: { email: true } })
  const emails = team.map((u) => u.email)
  if (emails.length === 0) return Response.json({ sessions: [] })

  const rows = await db.$queryRawUnsafe<{ email: string; ipAddress: string | null; userAgent: string | null; updatedAt: Date }[]>(
    `SELECT DISTINCT ON (u.email) u.email, s."ipAddress", s."userAgent", s."updatedAt"
     FROM neon_auth."user" u
     JOIN neon_auth.session s ON s."userId" = u.id
     WHERE u.email = ANY($1)
     ORDER BY u.email, s."updatedAt" DESC`,
    emails,
  )

  return Response.json({
    sessions: rows.map((r) => ({ email: r.email, ipAddress: r.ipAddress, userAgent: r.userAgent, lastSeenAt: r.updatedAt })),
  })
}
