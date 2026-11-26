import { db } from '@/lib/db'

// Документ становится «Отправлен», только когда сообщение со ссылкой на него (/d/<token>) реально ушло клиенту.
// Раньше статус ставился уже при вставке ссылки в черновик — менеджер видел «Отправлен», хотя клиент ничего не получил.
// Вызывается после успешной отправки текста в любом канале. Отдельный модуль без зависимостей, чтобы не было циклов импорта.
export async function markDocumentsSent(companyId: string, contactId: string, text: string | null | undefined) {
  if (!text || !text.includes('/d/')) return
  const tokens = [...new Set([...text.matchAll(/\/d\/([A-Za-z0-9_-]{16,64})/g)].map((m) => m[1]))]
  if (!tokens.length) return
  await db.document
    .updateMany({ where: { companyId, contactId, token: { in: tokens }, status: 'DRAFT' }, data: { status: 'SENT' } })
    .catch((e) => console.error('markDocumentsSent failed:', e))
}
