import { db } from '@/lib/db'

// Число чатов, где последнее сообщение — от клиента, а мы ещё не ответили.
// Это значок на иконке мобильного приложения. Отдельного "прочитано/не
// прочитано" в инбоксе нет, поэтому считаем по переписке: не нужна миграция,
// и число уходит само, как только менеджер ответил (из Wabio или с телефона).
//
// Считаем только открытые сделки (не выиграна/проиграна) и не закрытые/
// архивные чаты; правило видимости то же, что в инбоксе и /api/deals —
// агент видит только свои и ещё не разобранные.
export async function countAwaitingReply(user: { id: string; companyId: string; role: string }): Promise<number> {
  const agentOnly = user.role === 'AGENT'
  const rows = await db.$queryRaw<{ count: number }[]>`
    SELECT count(DISTINCT d."contactId")::int AS count
    FROM "Deal" d
    JOIN "PipelineStage" s ON s.id = d."stageId"
    WHERE d."companyId" = ${user.companyId}
      AND s."isWon" = false AND s."isLost" = false
      AND d."chatStatus" NOT IN ('CLOSED', 'ARCHIVED')
      AND (${!agentOnly} OR d."assigneeId" = ${user.id} OR d."assigneeId" IS NULL)
      AND (
        SELECT m.direction FROM "Message" m
        WHERE m."contactId" = d."contactId" AND NOT (m.direction = 'OUTBOUND' AND m.automated)
        ORDER BY m."createdAt" DESC LIMIT 1
      ) = 'INBOUND'
  `
  return rows[0]?.count ?? 0
}
