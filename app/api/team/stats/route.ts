import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

// GET: профили сотрудников — кол-во сделок, эффективность (win-rate), сумма
// выигранных сделок, задачи. Считаем в JS одним проходом по выгруженным
// сделкам/задачам — дешевле, чем N+1 запросов на сотрудника.
// Права: Менеджер (AGENT) видит только свой профиль, Владелец/Админ — всех.
export async function GET() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const isManager = dbUser.role === 'AGENT'
  const userWhere = isManager ? { id: dbUser.id } : { companyId: dbUser.companyId }
  const scopedAssignee = isManager ? { assigneeId: dbUser.id } : { assigneeId: { not: null } }

  const [users, deals, tasks] = await Promise.all([
    db.user.findMany({ where: userWhere, orderBy: { createdAt: 'asc' } }),
    db.deal.findMany({
      where: { companyId: dbUser.companyId, ...scopedAssignee },
      select: { assigneeId: true, budget: true, pipelineStage: { select: { isWon: true, isLost: true } } },
    }),
    db.task.findMany({
      where: { companyId: dbUser.companyId, ...scopedAssignee },
      select: { assigneeId: true, done: true, dueAt: true },
    }),
  ])

  const now = new Date()
  const stats = users.map((u) => {
    const myDeals = deals.filter((d) => d.assigneeId === u.id)
    const won = myDeals.filter((d) => d.pipelineStage.isWon)
    const lost = myDeals.filter((d) => d.pipelineStage.isLost)
    const open = myDeals.length - won.length - lost.length
    const closedCount = won.length + lost.length
    const winRate = closedCount > 0 ? Math.round((won.length / closedCount) * 100) : null
    const revenueWon = won.reduce((sum, d) => sum + (d.budget ?? 0), 0)

    const myTasks = tasks.filter((t) => t.assigneeId === u.id)
    const tasksOpen = myTasks.filter((t) => !t.done).length
    const tasksDone = myTasks.filter((t) => t.done).length
    const tasksOverdue = myTasks.filter((t) => !t.done && t.dueAt && t.dueAt < now).length

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      dealsTotal: myDeals.length,
      dealsOpen: open,
      dealsWon: won.length,
      dealsLost: lost.length,
      winRate,
      revenueWon,
      tasksOpen,
      tasksDone,
      tasksOverdue,
    }
  })

  return Response.json({ stats, meId: dbUser.id, isManager })
}
