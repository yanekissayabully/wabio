// Наполняет демо-данными тестовую компанию для ревью в App Store / Google Play:
// несколько чатов с перепиской и сделки по этапам, чтобы ревьюер не увидел пустой экран.
//
// Запуск (компанию сначала нужно зарегистрировать на сайте, email — того, кто будет в ней):
//   DATABASE_URL=<боевая прямая ссылка> node scripts/seed-demo.cjs demo@example.com
//
// Что делает: берёт компанию пользователя с этим email, добавляет демо-номер
// WhatsApp (без токена — отправка из демо уйдёт в ошибку, настоящему клиенту
// ничего не уходит), 6 вымышленных контактов с перепиской и сделками.
// Повторный запуск ничего не дублирует. Ничего не удаляет.
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()

const email = process.argv[2]
if (!email) {
  console.error('Укажите email пользователя тестовой компании')
  process.exit(1)
}

// Все номера вымышленные, в диапазоне, который не выдаётся реальным абонентам.
const CHATS = [
  { waId: '77000000001', name: 'Айгерим Нурланова', stage: 1, last: 'in', msgs: [['in', 'Здравствуйте! Подскажите, есть ли в наличии платье в красном цвете, размер 44?'], ['out', 'Добрый день, Айгерим! Да, есть. Могу отправить фото и цену.'], ['in', 'Да, пожалуйста. И можно ли доставку в Астану?']] },
  { waId: '77000000002', name: 'Данияр Сейтказин', stage: 2, last: 'out', msgs: [['in', 'Добрый день. Интересует оптовый заказ, 50 штук.'], ['out', 'Здравствуйте, Данияр! Отправил вам подборку и прайс. Посмотрите, пожалуйста.']] },
  { waId: '77000000003', name: 'Мадина Ержанова', stage: 3, last: 'in', msgs: [['out', 'Мадина, ваш предзаказ подтверждён, срок 3 дня.'], ['in', 'Спасибо! А можно изменить адрес доставки?']] },
  { waId: '77000000004', name: 'Тимур Алиев', stage: 4, last: 'out', msgs: [['in', 'Готов оплатить, выставьте счёт, пожалуйста.'], ['out', 'Выставил счёт, ссылка для оплаты у вас в сообщении выше.']] },
  { waId: '77000000005', name: 'Салтанат Омарова', stage: 5, last: 'out', msgs: [['in', 'Получила заказ, всё отлично, спасибо!'], ['out', 'Рады, что всё понравилось! Будем ждать вас снова.']] },
  { waId: '77000000006', name: 'Ержан Бекмуратов', stage: 0, last: 'in', msgs: [['in', 'Добрый вечер! Сколько стоит доставка в Алматы?']] },
]

;(async () => {
  const user = await db.user.findUnique({ where: { email } })
  if (!user) throw new Error(`Пользователь ${email} не найден — сначала зарегистрируйтесь на сайте`)
  const companyId = user.companyId

  const stages = await db.pipelineStage.findMany({ where: { companyId }, orderBy: { order: 'asc' } })
  if (stages.length === 0) throw new Error('У компании нет этапов воронки — войдите в неё на сайте один раз и запустите скрипт снова')

  if (await db.contact.findFirst({ where: { companyId, waId: CHATS[0].waId } })) {
    console.log('Демо-данные уже есть, ничего не делаю')
    return
  }

  const account = await db.whatsAppAccount.upsert({
    where: { wabaId: `demo-waba-${companyId}` },
    update: {},
    create: { companyId, wabaId: `demo-waba-${companyId}`, phoneNumberId: `demo-phone-${companyId}`, displayPhoneNumber: '+7 700 000 0000', status: 'ACTIVE' },
  })

  const now = Date.now()
  let i = 0
  for (const chat of CHATS) {
    const contact = await db.contact.create({ data: { companyId, waId: chat.waId, name: chat.name, lastMessageAt: new Date(now - i * 3600_000) } })
    // Сообщения расставляем по времени так, чтобы последнее было ровно у нужного направления
    for (let m = 0; m < chat.msgs.length; m++) {
      const [dir, body] = chat.msgs[m]
      await db.message.create({
        data: {
          companyId,
          whatsappAccountId: account.id,
          contactId: contact.id,
          direction: dir === 'in' ? 'INBOUND' : 'OUTBOUND',
          type: 'text',
          body,
          status: dir === 'out' ? 'read' : null,
          senderId: dir === 'out' ? user.id : null,
          createdAt: new Date(now - i * 3600_000 - (chat.msgs.length - m) * 60_000),
        },
      })
    }
    const stage = stages[Math.min(chat.stage, stages.length - 1)]
    await db.deal.create({ data: { companyId, contactId: contact.id, title: chat.name, stageId: stage.id, assigneeId: user.id, assignedAt: new Date() } })
    i++
  }
  console.log(`Готово: 6 чатов и 6 сделок в компании ${companyId}`)
})()
  .catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
