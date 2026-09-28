import { db } from '@/lib/db'

// Вызывается после успешной исходящей отправки — переводит открытую сделку
// контакта в "ожидание ответа клиента" (если сделка уже закрыта/в архиве —
// не трогаем её, это осознанное состояние, не результат обычной переписки).
export async function markWaitingClient(contactId: string) {
  await db.deal.updateMany({
    where: { contactId, chatStatus: { in: ['IN_PROGRESS', 'PAUSED'] } },
    // Менеджер ответил — цикл ожидания закрыт, сбрасываем метку SLA-напоминания,
    // чтобы при следующем сообщении клиента без ответа могло сработать заново.
    data: { chatStatus: 'WAITING_CLIENT', slaReminderAt: null },
  })
}
