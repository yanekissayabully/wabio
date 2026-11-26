import crypto from 'crypto'
import { parseQty } from '@/lib/item-input'
import type { DocumentType, Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { evaluateEventTriggers } from '@/lib/automations-engine'

// Документы клиентам: КП, счёт на оплату, договор, акт. Создаются из чата, у каждого публичная ссылка /d/<token>.
// Подпись: клиент отправляет в свой чат (WhatsApp, Telegram или Instagram) фразу с одноразовым кодом; вебхук
// вызывает signByMessage, и документ становится подписанным, только если код пришёл из чата ИМЕННО этого клиента.

export type DocItem = { name: string; qty: number; unit: string; price: number }

export const DOC_LABELS: Record<DocumentType, string> = {
  QUOTE: 'Коммерческое предложение',
  INVOICE: 'Счёт на оплату',
  CONTRACT: 'Договор',
  ACT: 'Акт выполненных работ',
}

// Что значит «подписать» для каждого типа: договор и акт — подпись, КП и счёт — подтверждение.
export const SIGN_VERB: Record<DocumentType, string> = {
  QUOTE: 'Принимаю коммерческое предложение',
  INVOICE: 'Подтверждаю счёт',
  CONTRACT: 'Подписываю договор',
  ACT: 'Подписываю акт',
}

export const DEFAULT_CONTRACT_TERMS = `1. Предмет договора
1.1. Исполнитель выполняет работы (оказывает услуги, поставляет товары), перечисленные в разделе «Состав и стоимость», а Заказчик принимает и оплачивает их.

2. Стоимость и порядок оплаты
2.1. Стоимость указана в разделе «Состав и стоимость» и меняется только по письменному согласию Сторон.
2.2. Заказчик вносит предоплату ____ % в течение ____ банковских дней после подписания договора, остаток — в течение ____ банковских дней после подписания акта.

3. Сроки
3.1. Исполнитель выполняет обязательства до ____________.
3.2. Если Заказчик задержал оплату, срок переносится на время задержки.

4. Сдача и приёмка
4.1. Результат Стороны оформляют актом. Если в течение ____ дней Заказчик не подписал акт и не сообщил о недостатках письменно, работы считаются принятыми.

5. Ответственность и споры
5.1. Споры Стороны решают переговорами, а если не договорились — в суде по законодательству Республики Казахстан.

6. Прочие условия
6.1. Договор вступает в силу со дня подписания. Подтверждение подписи Заказчиком через мессенджер с его номера (аккаунта) Стороны признают равнозначным собственноручной подписи.`

// ---- Сумма прописью (тенге — несклоняемое) ------------------------------------------------------------------
const ONES = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']
const ONES_F = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']
const TEENS = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать']
const TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто']
const HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот']
const SCALES: [string, string, string, boolean][] = [
  ['', '', '', false],
  ['тысяча', 'тысячи', 'тысяч', true],
  ['миллион', 'миллиона', 'миллионов', false],
  ['миллиард', 'миллиарда', 'миллиардов', false],
]

function plural(n: number, forms: [string, string, string]) {
  const n10 = n % 10
  const n100 = n % 100
  if (n10 === 1 && n100 !== 11) return forms[0]
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return forms[1]
  return forms[2]
}

function triplet(n: number, feminine: boolean) {
  const words: string[] = []
  words.push(HUNDREDS[Math.floor(n / 100)])
  const rest = n % 100
  if (rest >= 10 && rest < 20) words.push(TEENS[rest - 10])
  else {
    words.push(TENS[Math.floor(rest / 10)])
    words.push((feminine ? ONES_F : ONES)[rest % 10])
  }
  return words.filter(Boolean).join(' ')
}

export function amountInWords(amount: number) {
  let n = Math.floor(Math.abs(amount))
  if (n === 0) return 'Ноль тенге'
  const parts: string[] = []
  for (let i = 0; n > 0 && i < SCALES.length; i++) {
    const t = n % 1000
    if (t) {
      const [one, few, many, fem] = SCALES[i]
      parts.unshift([triplet(t, fem), i ? plural(t, [one, few, many]) : ''].filter(Boolean).join(' '))
    }
    n = Math.floor(n / 1000)
  }
  const s = `${parts.join(' ')} тенге`
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// ---- Позиции и итоги ----------------------------------------------------------------------------------------
export function normalizeItems(raw: unknown): DocItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((r) => {
      const o = (r ?? {}) as Record<string, unknown>
      return {
        name: String(o.name ?? '').trim().slice(0, 300),
        qty: Math.max(0, Math.round((parseQty(o.qty) || 0) * 1000) / 1000),
        unit: String(o.unit ?? 'шт').trim().slice(0, 20) || 'шт',
        price: Math.max(0, Math.round(Number(o.price) || 0)),
      }
    })
    .filter((i) => i.name && i.qty > 0)
    .slice(0, 100)
}

export function totals(items: DocItem[], vatPayer: boolean, vatRate: number) {
  const total = items.reduce((s, i) => s + Math.round(i.qty * i.price), 0)
  // Цены указываются с НДС: «в том числе НДС» = total × r / (100 + r).
  const vatAmount = vatPayer && vatRate > 0 ? Math.round((total * vatRate) / (100 + vatRate)) : 0
  return { total, vatAmount }
}

export function formatKzt(n: number) {
  return `${n.toLocaleString('ru-RU').replace(/ /g, ' ')} ₸`
}

// Код подписи: 6 символов без похожих (0/O, 1/I), чтобы его можно было набрать руками.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function newSignCode() {
  const bytes = crypto.randomBytes(6)
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

export function signPhrase(doc: { type: DocumentType; number: number; signCode: string | null }) {
  return `${SIGN_VERB[doc.type]} №${doc.number}. Код ${doc.signCode ?? ''}`
}

export function documentUrl(token: string) {
  return `${process.env.SITE_URL || 'https://wabio.kz'}/d/${token}`
}

// ---- Создание ----------------------------------------------------------------------------------------------
export async function createDocument(input: {
  companyId: string
  userId: string
  contactId: string
  dealId: string | null
  type: DocumentType
  items: DocItem[]
  clientName: string
  clientBin: string
  clientAddress: string
  note: string
}) {
  const req = await db.companyRequisites.findUnique({ where: { companyId: input.companyId } })
  const company = await db.company.findUnique({ where: { id: input.companyId }, select: { name: true } })
  const snapshot = {
    legalName: req?.legalName || company?.name || '',
    bin: req?.bin ?? '',
    address: req?.address ?? '',
    bankName: req?.bankName ?? '',
    iik: req?.iik ?? '',
    bik: req?.bik ?? '',
    kbe: req?.kbe ?? '17',
    director: req?.director ?? '',
    directorTitle: req?.directorTitle ?? 'Директор',
    phone: req?.phone ?? '',
    email: req?.email ?? '',
    vatPayer: req?.vatPayer ?? false,
    vatRate: req?.vatRate ?? 16,
  }
  const { total, vatAmount } = totals(input.items, snapshot.vatPayer, snapshot.vatRate)

  // Номер — следующий по порядку для типа документа в компании. Гонку двух одновременных созданий ловит уникальный
  // индекс (companyId, type, number) — тогда просто пробуем следующий номер.
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await db.document.findFirst({ where: { companyId: input.companyId, type: input.type }, orderBy: { number: 'desc' }, select: { number: true } })
    try {
      return await db.document.create({
        data: {
          companyId: input.companyId,
          dealId: input.dealId,
          contactId: input.contactId,
          type: input.type,
          number: (last?.number ?? 0) + 1,
          clientName: input.clientName.slice(0, 200),
          clientBin: input.clientBin.slice(0, 20),
          clientAddress: input.clientAddress.slice(0, 300),
          items: input.items as unknown as Prisma.InputJsonValue,
          total,
          vatAmount,
          note: input.note.slice(0, 3000),
          requisites: snapshot,
          terms: input.type === 'CONTRACT' ? req?.contractTerms?.trim() || DEFAULT_CONTRACT_TERMS : '',
          token: crypto.randomBytes(18).toString('base64url'),
          signCode: newSignCode(),
          createdById: input.userId,
        },
      })
    } catch (e) {
      if ((e as { code?: string })?.code === 'P2002' && attempt < 4) continue
      throw e
    }
  }
  throw new Error('document_number_conflict')
}

// ---- Подпись из входящего сообщения -------------------------------------------------------------------------
// Вызывается вебхуками WhatsApp, Telegram и Instagram для каждого входящего текста. Ищем в тексте 6-значный код;
// документ подписывается, только если код его и сообщение пришло из чата того же контакта, кому выдан документ.
export async function signByMessage(opts: { companyId: string; contactId: string; body: string | null; messageId: string; channel: string; peer: string }) {
  if (!opts.body) return null
  const codes = opts.body.toUpperCase().match(/\b[A-Z2-9]{6}\b/g)
  if (!codes) return null
  const doc = await db.document.findFirst({
    where: { companyId: opts.companyId, contactId: opts.contactId, signCode: { in: codes }, status: { in: ['DRAFT', 'SENT'] } },
  })
  if (!doc) return null
  const now = new Date()
  const signed = await db.document.update({
    where: { id: doc.id },
    data: { status: 'SIGNED', signedAt: now, signProof: { channel: opts.channel, peer: opts.peer, messageId: opts.messageId, at: now.toISOString(), text: opts.body.slice(0, 300) } },
  })
  if (doc.dealId) {
    await db.dealNote.create({ data: { dealId: doc.dealId, text: `✅ Клиент подписал: ${DOC_LABELS[doc.type]} №${doc.number} (${opts.channel}, ${now.toLocaleString('ru-RU', { timeZone: 'Asia/Almaty' })})` } })
  }
  // Автоматизации «Документ подписан» (например, перевести сделку на этап «Оплата»). Ошибка не отменяет подпись.
  await evaluateEventTriggers({ companyId: opts.companyId, contactId: opts.contactId, triggerType: 'DOCUMENT_SIGNED', eventKey: `doc:${doc.id}`, docType: doc.type }).catch((e) =>
    console.error('DOCUMENT_SIGNED automations failed:', e),
  )
  return signed
}
