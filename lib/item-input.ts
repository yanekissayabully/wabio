// Разбор того, что менеджер вводит в позициях сделки и документа. Общий для браузера и сервера, без зависимостей.

// Количество: «1,5» и «1.5» — одно и то же, пробелы игнорируем. Раньше Number('1,5') давал NaN, и сумма молча становилась 0 ₸.
export function parseQty(raw: unknown): number {
  if (typeof raw === 'number') return raw
  const v = String(raw ?? '').replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(v)) return NaN
  return Number(v)
}

export function qtyProblem(raw: string) {
  const v = raw.replace(/\s/g, '')
  if (!v) return 'Укажите количество'
  if (v.startsWith('-')) return 'Количество не может быть меньше нуля'
  const n = parseQty(v)
  if (!Number.isFinite(n)) return 'Количество — число, например 2 или 1,5'
  if (n <= 0) return 'Количество должно быть больше нуля'
  if (n > 1_000_000) return 'Слишком большое количество'
  return ''
}

// БИН / ИИН в Казахстане — ровно 12 цифр. Пустое значение допустимо (физлицо без реквизитов).
export function normalizeBin(raw: unknown) {
  return String(raw ?? '').replace(/[\s-]/g, '')
}
export function binProblem(raw: string) {
  const v = normalizeBin(raw)
  if (!v) return ''
  if (!/^\d+$/.test(v)) return 'БИН / ИИН — только цифры'
  if (v.length !== 12) return `БИН / ИИН — 12 цифр, сейчас ${v.length}`
  return ''
}
