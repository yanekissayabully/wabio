import type { PayMethod, PaymentKind } from '@prisma/client'
import { db } from '@/lib/db'
import { evaluateEventTriggers } from '@/lib/automations-engine'
import { openMessageMedia } from '@/lib/media-source'
import { checkReceiptText, pdfText } from '@/lib/kaspi-receipt'
import { dealPaid } from '@/lib/pipelines'

// Оплаты по сделке: ручные отметки менеджера и чеки Kaspi из чата. Подтверждённая оплата (не возврат) запускает
// автоматизации «Получена оплата», а когда оплаты покрыли сумму сделки — ещё и «Сделка оплачена полностью».

export const METHOD_LABELS: Record<PayMethod, string> = { CASH: 'наличные', TRANSFER: 'перевод', KASPI: 'Kaspi', CARD: 'карта', OTHER: 'другое' }
const kzt = (n: number) => `${n.toLocaleString('ru-RU').replace(/ /g, ' ')} ₸`
const MAX_PDF_BYTES = 10 * 1024 * 1024
const RECEIPT_MAX_AGE_MS = 48 * 3600_000 // чек старше двух суток — подозрительно (старый чек за другой заказ)

async function latestDeal(contactId: string) {
  return (
    (await db.deal.findFirst({ where: { contactId, pipelineStage: { isWon: false, isLost: false } }, orderBy: { createdAt: 'desc' }, select: { id: true } })) ??
    (await db.deal.findFirst({ where: { contactId }, orderBy: { createdAt: 'desc' }, select: { id: true } }))
  )
}

async function afterConfirmed(payment: { id: string; companyId: string; dealId: string | null; contactId: string | null; amount: number; kind: PaymentKind; method: PayMethod }) {
  let fullyPaid = false
  let budget = 0
  if (payment.dealId) {
    const deal = await db.deal.findUnique({ where: { id: payment.dealId }, select: { budget: true } })
    budget = deal?.budget ?? 0
    const paid = await dealPaid(payment.dealId)
    const head = payment.kind === 'REFUND' ? `↩️ Возврат ${kzt(payment.amount)} (${METHOD_LABELS[payment.method]})` : `💰 Оплата ${kzt(payment.amount)} (${METHOD_LABELS[payment.method]})`
    const tail = !budget ? '' : paid >= budget ? ' · ✅ сделка оплачена полностью' : ` · оплачено ${kzt(paid)} из ${kzt(budget)}, не хватает ${kzt(budget - paid)}`
    await db.dealNote.create({ data: { dealId: payment.dealId, text: head + tail } })
    fullyPaid = payment.kind === 'PAYMENT' && budget > 0 && paid >= budget
  }
  if (payment.kind === 'PAYMENT' && payment.contactId) {
    await evaluateEventTriggers({ companyId: payment.companyId, contactId: payment.contactId, triggerType: 'PAYMENT_RECEIVED', eventKey: `pay:${payment.id}` }).catch((e) =>
      console.error('PAYMENT_RECEIVED automations failed:', e),
    )
    // Один раз на сделку и сумму: если сумму сделки потом поднимут и доплатят — сработает снова.
    if (fullyPaid && payment.dealId) {
      await evaluateEventTriggers({ companyId: payment.companyId, contactId: payment.contactId, triggerType: 'PAYMENT_FULL', eventKey: `payfull:${payment.dealId}:${budget}` }).catch((e) =>
        console.error('PAYMENT_FULL automations failed:', e),
      )
    }
  }
}

export async function addManualPayment(input: { companyId: string; userId: string; contactId: string; amount: number; method: PayMethod; kind: PaymentKind; note: string }) {
  const deal = await latestDeal(input.contactId)
  const payment = await db.payment.create({
    data: {
      companyId: input.companyId,
      dealId: deal?.id ?? null,
      contactId: input.contactId,
      amount: Math.round(input.amount),
      method: input.method,
      kind: input.kind,
      status: 'CONFIRMED',
      source: 'manual',
      note: input.note.slice(0, 500),
      createdById: input.userId,
      confirmedById: input.userId,
      confirmedAt: new Date(),
    },
  })
  await afterConfirmed(payment)
  return payment
}

export async function decidePayment(companyId: string, userId: string, paymentId: string, decision: 'CONFIRMED' | 'REJECTED', amount?: number) {
  const p = await db.payment.findUnique({ where: { id: paymentId } })
  if (!p || p.companyId !== companyId) return null
  if (p.status !== 'PENDING') return p
  const updated = await db.payment.update({
    where: { id: paymentId },
    data: { status: decision, confirmedById: userId, confirmedAt: new Date(), ...(decision === 'CONFIRMED' && amount && amount > 0 ? { amount: Math.round(amount) } : {}) },
  })
  if (decision === 'CONFIRMED') await afterConfirmed(updated)
  return updated
}

// Сводка по сделке клиента: сумма сделки (бюджет), оплачено (подтверждённые оплаты минус возвраты), долг.
export async function paymentSummary(companyId: string, contactId: string) {
  const deal = await db.deal.findFirst({ where: { contactId }, orderBy: { createdAt: 'desc' }, select: { id: true, budget: true, title: true } })
  const payments = await db.payment.findMany({ where: { companyId, contactId }, orderBy: { createdAt: 'desc' }, take: 100 })
  const dealPayments = deal ? payments.filter((p) => p.dealId === deal.id) : payments
  const paid = dealPayments.filter((p) => p.status === 'CONFIRMED').reduce((s, p) => s + (p.kind === 'REFUND' ? -p.amount : p.amount), 0)
  const budget = deal?.budget ?? null
  return { dealId: deal?.id ?? null, budget, paid, due: budget !== null ? Math.max(0, budget - paid) : null, payments }
}

// Входящий PDF в чате: если это чек Kaspi — заводим оплату «ждёт подтверждения» и пишем менеджеру в сделку.
// Обычные PDF (договоры, прайсы) тихо пропускаем. Повторно присланный чек (тот же номер) не засчитывается.
export async function processInboundReceipt(companyId: string, messageId: string) {
  const message = await db.message.findUnique({ where: { id: messageId } })
  if (!message || message.companyId !== companyId || message.direction !== 'INBOUND') return null
  const isPdf = (message.mediaMimeType ?? '').includes('pdf') || (message.mediaFilename ?? '').toLowerCase().endsWith('.pdf')
  if (!isPdf) return null

  const media = await openMessageMedia(message)
  if (!media.ok) return null
  const bytes = new Uint8Array(await media.res.arrayBuffer())
  if (bytes.length > MAX_PDF_BYTES) return null
  let text: string
  try {
    text = await pdfText(bytes)
  } catch {
    return null // битый или зашифрованный PDF — не чек
  }
  const req = await db.companyRequisites.findUnique({ where: { companyId }, select: { bin: true } })
  const check = checkReceiptText(text, req?.bin ?? '')
  if (check.kind !== 'kaspi') return null

  const deal = await latestDeal(message.contactId)
  if (check.receiptNo) {
    const dup = await db.payment.findUnique({ where: { companyId_receiptNo: { companyId, receiptNo: check.receiptNo } } })
    if (dup) {
      if (deal) await db.dealNote.create({ data: { dealId: deal.id, text: `⚠️ Клиент прислал чек Kaspi № ${check.receiptNo}, который уже был — повторно не засчитан` } })
      return { duplicate: true as const }
    }
  }
  // Чек всегда ждёт проверки менеджера (подделать PDF можно). Здесь только собираем, что в нём не так.
  const dealRow = deal ? await db.deal.findUnique({ where: { id: deal.id }, select: { budget: true } }) : null
  const due = dealRow?.budget ? Math.max(0, dealRow.budget - (await dealPaid(deal!.id))) : null
  const stale = check.paidAt ? Date.now() - check.paidAt.getTime() > RECEIPT_MAX_AGE_MS : null
  const problems: string[] = []
  if (check.sellerBinMatch === false) problems.push('БИН получателя в чеке не совпадает с вашим — деньги ушли не вам')
  if (check.sellerBinMatch === null) problems.push('получателя не проверить: укажите БИН в «Настройки → Реквизиты»')
  if (check.amount === null) problems.push('сумма в чеке не распознана')
  else if (due !== null && check.amount < due) problems.push(`недоплата ${kzt(due - check.amount)} (в чеке ${kzt(check.amount)}, к оплате ${kzt(due)})`)
  if (stale) problems.push(`чек старый: ${check.paidAt!.toLocaleString('ru-RU', { timeZone: 'Asia/Almaty', dateStyle: 'short', timeStyle: 'short' })}`)
  const payment = await db.payment.create({
    data: {
      companyId,
      dealId: deal?.id ?? null,
      contactId: message.contactId,
      amount: check.amount ?? 0,
      method: 'KASPI',
      status: 'PENDING',
      source: 'kaspi_receipt',
      receiptNo: check.receiptNo || null,
      messageId,
      paidAt: check.paidAt ?? undefined,
      check: { sellerBinMatch: check.sellerBinMatch, amountFound: check.amount !== null, due, underpaid: due !== null && check.amount !== null && check.amount < due, stale, receiptDate: check.paidAt?.toISOString() ?? null, problems, snippet: check.snippet },
    },
  })
  if (deal) {
    const head = `🧾 Клиент прислал чек Kaspi${check.amount ? ` на ${kzt(check.amount)}` : ''}. Оплата ещё НЕ засчитана — проверьте и подтвердите в «Оплата».`
    const text = problems.length ? [head, ...problems.map((p) => `⚠️ ${p}`)].join('\n') : `${head} Получатель и сумма сходятся.`
    await db.dealNote.create({ data: { dealId: deal.id, text } })
  }
  return { payment }
}
