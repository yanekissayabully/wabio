import { db } from '@/lib/db'

const ACTIVE_STATUSES = ['IN_PROGRESS', 'WAITING_CLIENT', 'PAUSED'] as const

// Подбирает ответственного для новой сделки по правилам компании.
// null — распределение выключено или некому назначать.
//
// Порядок применения (не смешивание в одну формулу — последовательность):
// 1. useSchedule — жёсткий фильтр: только те, кто сейчас на смене (если на
//    смене никого нет, фильтр не режет пул — иначе сделки повисали бы совсем без шанса).
// 2. rule.method — один из способов выбрать среди отфильтрованных:
//    - WORKLOAD: у кого меньше всего "активных чатов" (статус IN_PROGRESS/
//      WAITING_CLIENT/PAUSED — закрытые и архивные не считаются)
//    - PERCENTAGE: по ручным весовым квотам сотрудников (User.distributionWeight,
//      %) — smooth weighted round-robin, сходится к заданным пропорциям
//    - NONE: round-robin (кому назначали давнее всего)
export async function pickAssignee(companyId: string): Promise<string | null> {
  const [rule, company, members] = await Promise.all([
    db.distributionRule.findUnique({ where: { companyId } }),
    db.company.findUnique({ where: { id: companyId } }),
    db.user.findMany({ where: { companyId } }),
  ])
  if (!rule?.enabled || members.length === 0) return null

  let candidates = members

  if (rule.useSchedule) {
    const tzOffset = company?.timezoneOffsetMinutes ?? 300
    const now = new Date(Date.now() + tzOffset * 60000)
    const dayOfWeek = now.getUTCDay()
    const minuteOfDay = now.getUTCHours() * 60 + now.getUTCMinutes()
    const schedules = await db.workSchedule.findMany({
      where: { userId: { in: members.map((m) => m.id) }, dayOfWeek },
    })
    const onShift = new Set(
      schedules.filter((s) => minuteOfDay >= s.startMinute && minuteOfDay <= s.endMinute).map((s) => s.userId),
    )
    const filtered = candidates.filter((m) => onShift.has(m.id))
    if (filtered.length > 0) candidates = filtered
  }

  if (candidates.length === 1) return candidates[0].id

  if (rule.method === 'WORKLOAD') {
    const counts = await Promise.all(
      candidates.map(async (m) => ({
        id: m.id,
        count: await db.deal.count({ where: { assigneeId: m.id, chatStatus: { in: [...ACTIVE_STATUSES] } } }),
      })),
    )
    counts.sort((a, b) => a.count - b.count)
    return counts[0].id
  }

  if (rule.method === 'PERCENTAGE') {
    const weighted = candidates.filter((c) => c.distributionWeight > 0)
    if (weighted.length > 0) return pickSmoothWeighted(weighted)
    // никому не выставили квоту — падаем в round-robin, чтобы не зависнуть
  }

  return pickRoundRobin(candidates)
}

// Классический smooth weighted round-robin (тот же алгоритм, что в nginx):
// у каждого кандидата есть накопленный counter, на каждый выбор он растёт на
// свой вес, побеждает максимальный, у победителя counter уменьшается на сумму
// всех весов. Гарантированно сходится к заданным % на длинной дистанции,
// а не просто "в среднем как повезёт" как при случайном выборе.
async function pickSmoothWeighted(candidates: { id: string; distributionWeight: number; distributionCounter: number }[]) {
  const totalWeight = candidates.reduce((s, c) => s + c.distributionWeight, 0)
  const withNewCounters = candidates.map((c) => ({ ...c, counter: c.distributionCounter + c.distributionWeight }))
  withNewCounters.sort((a, b) => b.counter - a.counter)
  const winner = withNewCounters[0]

  await db.$transaction(
    withNewCounters.map((c) =>
      db.user.update({
        where: { id: c.id },
        data: { distributionCounter: c.id === winner.id ? c.counter - totalWeight : c.counter },
      }),
    ),
  )
  return winner.id
}

async function pickRoundRobin(candidates: { id: string }[]) {
  const recent = await db.deal.findMany({
    where: { assigneeId: { in: candidates.map((c) => c.id) } },
    orderBy: { createdAt: 'desc' },
    distinct: ['assigneeId'],
    select: { assigneeId: true, createdAt: true },
  })
  const lastAssignedAt = new Map(recent.map((d) => [d.assigneeId as string, d.createdAt.getTime()]))
  const sorted = [...candidates].sort((a, b) => (lastAssignedAt.get(a.id) ?? 0) - (lastAssignedAt.get(b.id) ?? 0))
  return sorted[0].id
}
