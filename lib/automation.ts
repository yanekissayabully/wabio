import { db } from '@/lib/db'
import { phoneLabel } from '@/lib/phone'

// Phase 2 автоматизация — вместо автоматических WhatsApp-рассылок (риск
// нарушить окно 24ч / политику шаблонов Meta) генерируем ЗАДАЧИ менеджеру:
// это безопаснее, ничего никуда не отправляет само, но не даёт забыть про
// сделку. Запускается раз в сутки через Vercel Cron (см. app/api/cron/automation).
//
// SLA-напоминание "клиент ждёт 12+ минут" сюда не входит — оно живое,
// считается на каждом опросе /api/notifications/poll, пока у менеджера
// открыт инбокс (см. там), т.к. на тарифе Vercel Hobby cron может
// выполняться не чаще раза в сутки — для 12-минутного порога это бесполезно.

const PAYMENT_STAGE_RE = /сч[её]т|оплат/i
const PAYMENT_CHECK_AFTER_MS = 24 * 60 * 60 * 1000
const NPS_AFTER_MS = 2 * 60 * 60 * 1000
const REENGAGEMENT_AFTER_MS = 30 * 24 * 60 * 60 * 1000
const AUTO_CLOSE_AFTER_MS = 7 * 24 * 60 * 60 * 1000

// "Счёт выставлен, оплаты 24ч+ нет" — задача проверить оплату у клиента.
// Определяем этап-со-счётом эвристически по названию (счёт/оплат), т.к.
// этапы воронки настраиваются свободно и специального флага для этого нет.
export async function runPaymentChecks() {
  const now = new Date()
  const cutoff = new Date(now.getTime() - PAYMENT_CHECK_AFTER_MS)

  const candidates = await db.deal.findMany({
    where: {
      paymentCheckAt: null,
      stageEnteredAt: { lte: cutoff },
      pipelineStage: { isWon: false, isLost: false },
    },
    include: { pipelineStage: true, contact: true },
  })

  let created = 0
  for (const deal of candidates) {
    if (!PAYMENT_STAGE_RE.test(deal.pipelineStage.name)) continue
    await db.$transaction([
      db.task.create({
        data: {
          companyId: deal.companyId,
          dealId: deal.id,
          assigneeId: deal.assigneeId,
          title: `Проверить оплату: ${deal.contact.name || phoneLabel(deal.contact.waId)}`,
          description: `Сделка «${deal.title}» больше 24 часов в этапе «${deal.pipelineStage.name}» — уточните у клиента статус оплаты.`,
          dueAt: now,
        },
      }),
      db.deal.update({ where: { id: deal.id }, data: { paymentCheckAt: now } }),
    ])
    created++
  }
  return created
}

// Сделка выиграна 2+ часа назад — задача запросить отзыв/оценку (NPS)
// у клиента. Не шлём это в WhatsApp автоматически — просто напоминаем
// менеджеру спросить, он и так уже переписывается с клиентом.
export async function runNpsRequests() {
  const now = new Date()
  const cutoff = new Date(now.getTime() - NPS_AFTER_MS)

  const candidates = await db.deal.findMany({
    where: {
      npsRequestedAt: null,
      wonAt: { not: null, lte: cutoff },
    },
    include: { contact: true },
  })

  if (candidates.length === 0) return 0

  await db.$transaction([
    db.task.createMany({
      data: candidates.map((deal) => ({
        companyId: deal.companyId,
        dealId: deal.id,
        assigneeId: deal.assigneeId,
        title: `Запросить отзыв: ${deal.contact.name || phoneLabel(deal.contact.waId)}`,
        description: `Сделка «${deal.title}» закрыта успешно — спросите клиента, всё ли устроило (NPS), это помогает удерживать качество сервиса.`,
        dueAt: now,
      })),
    }),
    db.deal.updateMany({ where: { id: { in: candidates.map((d) => d.id) } }, data: { npsRequestedAt: now } }),
  ])
  return candidates.length
}

// Контакт когда-то купил, но 30+ дней тишины и нет открытой сделки —
// задача "напомнить о себе" тому же менеджеру, который вёл прошлую продажу.
export async function runReengagement() {
  const now = new Date()
  const cutoff = new Date(now.getTime() - REENGAGEMENT_AFTER_MS)

  const candidates = await db.contact.findMany({
    where: {
      lastDealAt: { not: null, lte: cutoff },
      reengagementAt: null, // сбрасывается в null при новой покупке (см. PATCH /api/deals/[id]) — можно сработать заново
      OR: [{ lastMessageAt: null }, { lastMessageAt: { lte: cutoff } }],
    },
    include: {
      deals: {
        where: { pipelineStage: { isWon: false, isLost: false } },
        select: { id: true },
        take: 1,
      },
    },
  })

  let created = 0
  for (const contact of candidates) {
    if (contact.deals.length > 0) continue // есть открытая сделка — не мешаем текущей работе

    const lastWonDeal = await db.deal.findFirst({
      where: { contactId: contact.id, pipelineStage: { isWon: true } },
      orderBy: { wonAt: 'desc' },
    })

    await db.$transaction([
      db.task.create({
        data: {
          companyId: contact.companyId,
          assigneeId: lastWonDeal?.assigneeId ?? null,
          title: `Напомнить о себе: ${contact.name || phoneLabel(contact.waId)}`,
          description: '30+ дней с последней покупки и без переписки — хороший повод написать клиенту с новым предложением.',
          dueAt: now,
        },
      }),
      db.contact.update({ where: { id: contact.id }, data: { reengagementAt: now } }),
    ])
    created++
  }
  return created
}

// Чат молчит 7+ дней (ни клиент, ни менеджер не писали) — переводим его в
// chatStatus CLOSED. Это не влияет на этап воронки (сделка не выигрывается и
// не проигрывается), только снимает чат с "загруженности" распределения и
// уводит его в архив в интерфейсе. Тихо, без задачи — это housekeeping, а не
// то, что требует действия менеджера прямо сейчас.
export async function runAutoCloseInactiveChats() {
  const now = new Date()
  const cutoff = new Date(now.getTime() - AUTO_CLOSE_AFTER_MS)

  const result = await db.deal.updateMany({
    where: {
      chatStatus: { in: ['IN_PROGRESS', 'WAITING_CLIENT', 'PAUSED'] },
      pipelineStage: { isWon: false, isLost: false },
      contact: { OR: [{ lastMessageAt: null }, { lastMessageAt: { lte: cutoff } }] },
    },
    data: { chatStatus: 'CLOSED' },
  })
  return result.count
}
