import { db } from '@/lib/db'
import { seedDefaultStages } from '@/lib/default-stages'

// Публичное демо: кнопка «Посмотреть демо» на странице входа заходит в отдельную компанию с вымышленными данными.
// Пользователь демо — с ролью AGENT (нет настроек, команды, удаления аккаунта), а данные раз в сутки сбрасываются.
// Логин и пароль берутся из переменных DEMO_EMAIL / DEMO_PASSWORD (без них демо выключено).
export const DEMO_SLUG = 'demo'

export function demoCredentials(): { email: string; password: string } | null {
  const email = process.env.DEMO_EMAIL?.trim().toLowerCase()
  const password = process.env.DEMO_PASSWORD
  return email && password ? { email, password } : null
}

// Все номера вымышленные, в диапазоне, который не выдаётся реальным абонентам.
const CHATS = [
  { waId: '77000000001', name: 'Айгерим Нурланова', stage: 1, msgs: [['in', 'Здравствуйте! Подскажите, есть ли в наличии платье в красном цвете, размер 44?'], ['out', 'Добрый день, Айгерим! Да, есть. Могу отправить фото и цену.'], ['in', 'Да, пожалуйста. И можно ли доставку в Астану?']] },
  { waId: '77000000002', name: 'Данияр Сейтказин', stage: 2, msgs: [['in', 'Добрый день. Интересует оптовый заказ, 50 штук.'], ['out', 'Здравствуйте, Данияр! Отправил вам подборку и прайс. Посмотрите, пожалуйста.']] },
  { waId: '77000000003', name: 'Мадина Ержанова', stage: 3, msgs: [['out', 'Мадина, ваш предзаказ подтверждён, срок 3 дня.'], ['in', 'Спасибо! А можно изменить адрес доставки?']] },
  { waId: '77000000004', name: 'Тимур Алиев', stage: 4, msgs: [['in', 'Готов оплатить, выставьте счёт, пожалуйста.'], ['out', 'Выставил счёт, ссылка для оплаты у вас в сообщении выше.']] },
  { waId: '77000000005', name: 'Салтанат Омарова', stage: 5, msgs: [['in', 'Получила заказ, всё отлично, спасибо!'], ['out', 'Рады, что всё понравилось! Будем ждать вас снова.']] },
  { waId: '77000000006', name: 'Ержан Бекмуратов', stage: 0, msgs: [['in', 'Добрый вечер! Сколько стоит доставка в Алматы?']] },
] as const

// Создаёт (если нет) вход демо-пользователя в Neon Auth. Запрос идёт напрямую, а не через auth.signUp: тот выставляет
// куки сессии, и администратор, запустивший сброс, оказался бы вошедшим под демо-пользователем.
async function ensureIdentity(email: string, password: string) {
  const rows = await db.$queryRaw<{ id: string }[]>`SELECT id FROM neon_auth."user" WHERE email = ${email} LIMIT 1`
  if (rows.length === 0) {
    const base = process.env.NEON_AUTH_BASE_URL
    if (!base) throw new Error('NEON_AUTH_BASE_URL не задан')
    const res = await fetch(`${base.replace(/\/$/, '')}/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: process.env.SITE_URL || 'https://wabio.kz' },
      body: JSON.stringify({ email, password, name: 'Демо' }),
    })
    if (!res.ok) throw new Error(`Не удалось создать демо-вход в Neon Auth: ${res.status} ${(await res.text()).slice(0, 200)}`)
  }
  // Почту подтверждаем сами: письмо на демо-адрес никто не прочитает.
  await db.$executeRaw`UPDATE neon_auth."user" SET "emailVerified" = true WHERE email = ${email}`
}

// Заводит демо-компанию и пользователя и возвращает их; ничего не меняет, если всё уже есть.
export async function ensureDemoCompany() {
  const creds = demoCredentials()
  if (!creds) throw new Error('DEMO_EMAIL и DEMO_PASSWORD не заданы')
  await ensureIdentity(creds.email, creds.password)

  const existing = await db.user.findUnique({ where: { email: creds.email } })
  let companyId = existing?.companyId
  if (!companyId) {
    const company = (await db.company.findUnique({ where: { slug: DEMO_SLUG } })) ?? (await db.company.create({ data: { name: 'Wabio Демо', slug: DEMO_SLUG } }))
    companyId = company.id
  }
  const user = await db.user.upsert({
    where: { email: creds.email },
    update: { role: 'AGENT' },
    create: { email: creds.email, name: 'Демо-менеджер', companyId, role: 'AGENT' },
  })
  await seedDefaultStages(companyId)
  return { companyId, userId: user.id }
}

// Стирает переписку и сделки демо-компании и заполняет заново — так что любые правки посетителей живут не дольше суток.
export async function resetDemo() {
  const { companyId, userId } = await ensureDemoCompany()
  const company = await db.company.findUnique({ where: { id: companyId }, select: { slug: true } })
  if (company?.slug !== DEMO_SLUG) throw new Error('Компания демо-пользователя не помечена как демо — сброс отменён')

  await db.task.deleteMany({ where: { companyId } })
  await db.contact.deleteMany({ where: { companyId } }) // сообщения и сделки удаляются каскадом

  const stages = await db.pipelineStage.findMany({ where: { companyId }, orderBy: { order: 'asc' } })
  const account = await db.whatsAppAccount.upsert({
    where: { wabaId: `demo-waba-${companyId}` },
    update: {},
    create: { companyId, wabaId: `demo-waba-${companyId}`, phoneNumberId: `demo-phone-${companyId}`, displayPhoneNumber: '+7 700 000 0000', status: 'ACTIVE' },
  })

  const now = Date.now()
  let i = 0
  for (const chat of CHATS) {
    const contact = await db.contact.create({ data: { companyId, waId: chat.waId, name: chat.name, lastMessageAt: new Date(now - i * 3600_000) } })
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
          senderId: dir === 'out' ? userId : null,
          createdAt: new Date(now - i * 3600_000 - (chat.msgs.length - m) * 60_000),
        },
      })
    }
    const stage = stages[Math.min(chat.stage, stages.length - 1)]
    await db.deal.create({ data: { companyId, contactId: contact.id, title: chat.name, stageId: stage.id, assigneeId: userId, assignedAt: new Date() } })
    i++
  }
  return { companyId, chats: CHATS.length }
}
