import { db } from '@/lib/db'

// Может ли сотрудник видеть чат: контакт своей компании, а агент — только свои и неразобранные диалоги
// (та же логика, что в инбоксе и в /api/chats/[contactId]/messages).
export async function canSeeContact(user: { id: string; companyId: string; role: string }, contactId: string) {
  const contact = await db.contact.findUnique({ where: { id: contactId }, select: { companyId: true } })
  if (!contact || contact.companyId !== user.companyId) return false
  if (user.role !== 'AGENT') return true
  const deal = await db.deal.findFirst({
    where: { contactId, pipelineStage: { isWon: false, isLost: false } },
    orderBy: { updatedAt: 'desc' },
    select: { assigneeId: true },
  })
  return !deal?.assigneeId || deal.assigneeId === user.id
}
