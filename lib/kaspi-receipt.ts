import crypto from 'crypto'
import { extractText } from 'unpdf'

// Разбор PDF-чека Kaspi. Логика перенесена из бота приёма оплат владельца (kaspi_check.py): Kaspi при «Поделиться»
// отдаёт PDF с текстовым слоем; форматов два — фискальный чек Kaspi Pay («Фискальный чек», «№ чека») и квитанция
// перевода (с БИК Kaspi Bank CASPKZKA). Проверяем: что это Kaspi, что деньги ушли нашему БИН (если он задан),
// достаём сумму и номер чека (по номеру один чек не засчитается дважды).
//
// Важно: это проверка по тексту файла, а не по данным Kaspi. Подделать PDF с нужным текстом возможно, поэтому
// чек всегда ждёт подтверждения менеджера (как и в исходном боте), а не засчитывается сам.

const KASPI_BIK = 'CASPKZKA'

export type ReceiptCheck =
  | { kind: 'not_kaspi' }
  | { kind: 'kaspi'; amount: number | null; receiptNo: string; sellerBinMatch: boolean | null; paidAt: Date | null; snippet: string }

export async function pdfText(bytes: Uint8Array): Promise<string> {
  // pdf.js «забирает» переданный буфер (detached) — отдаём копию, чтобы исходные байты остались целы.
  const { text } = await extractText(bytes.slice(), { mergePages: true })
  return text
}

function findAmount(text: string): number | null {
  // «15 000 ₸», «15 000,00 ₸», «15000 T», «15 000 тг». Берём максимальную: в чеке может быть ещё комиссия.
  // Разделители разрядов — только пробелы внутри строки: иначе номер с соседней строки «склеивается» с суммой
  // («№ 12345» + перенос + «15 000 ₸» = 1 234 515 000).
  const re = /(\d[\d   ]*(?:[.,]\d{1,2})?)[   ]*(?:₸|тг|KZT|T)/gi
  const amounts: number[] = []
  for (const m of text.matchAll(re)) {
    const v = Number(m[1].replace(/[   ]/g, '').replace(',', '.'))
    if (Number.isFinite(v) && v > 0) amounts.push(v)
  }
  return amounts.length ? Math.round(Math.max(...amounts)) : null
}

function looksLikeKaspi(text: string) {
  const low = text.toLowerCase()
  if (low.includes(KASPI_BIK.toLowerCase())) return true // квитанция перевода
  if (!low.includes('kaspi')) return false // ни «Kaspi Gold», ни «Kaspi ОФД»
  return low.includes('фискальный чек') || low.includes('№ чека')
}

function findReceiptNo(text: string) {
  const patterns = [
    /№\s*чека\s*[:\-]?\s*([A-Za-z0-9][A-Za-z0-9\-]{5,})/i, // фискальный чек Kaspi Pay: «№ чека QR17241493189»
    /№\s*квитанции\D*(\d{6,})/i,
    /квитанц\w*\D*(\d{6,})/i,
    /\bФП\s*[:\-]?\s*(\d{8,})/i, // фискальный признак — тоже уникален
  ]
  for (const p of patterns) {
    const m = text.match(p)
    if (m) return m[1]
  }
  return ''
}

// Дата операции в чеке: «11.12.2026 11:50» / «11.12.2026 11:50:23» / «11.12.2026». Время в чеке — Алматы (UTC+5).
function findPaidAt(text: string): Date | null {
  const m = text.match(/(\d{2})\.(\d{2})\.(\d{4})(?:[^\d]{1,3}(\d{1,2}):(\d{2}))?/)
  if (!m) return null
  const [, dd, mm, yyyy, hh = '12', mi = '00'] = m
  const d = new Date(Date.UTC(+yyyy, +mm - 1, +dd, +hh - 5, +mi))
  return Number.isNaN(d.getTime()) || +mm > 12 || +dd > 31 ? null : d
}

export function checkReceiptText(text: string, sellerBin: string): ReceiptCheck {
  if (!looksLikeKaspi(text)) return { kind: 'not_kaspi' }
  const bin = sellerBin.replace(/\D/g, '')
  return {
    kind: 'kaspi',
    amount: findAmount(text),
    // Номер не распознан — отпечаток текста чека: тот же файл повторно всё равно не засчитается.
    receiptNo: findReceiptNo(text) || `h:${crypto.createHash('sha256').update(text.replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 24)}`,
    sellerBinMatch: bin.length === 12 ? text.replace(/\s/g, '').includes(bin) : null, // null — БИН в реквизитах не указан
    paidAt: findPaidAt(text),
    snippet: text.replace(/\s+/g, ' ').trim().slice(0, 400),
  }
}
