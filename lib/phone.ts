// Нормализация номера телефона для дедупликации контактов — реальные вебхуки
// Meta всегда присылают wa_id в каноничном виде (код страны + номер, только
// цифры, без "+" и без ведущего "8"), а при ручном вводе/импорте менеджер
// может вписать номер как угодно ("+7 708...", "8708...", "8 (708)..." и
// т.д.) — без нормализации это создавало бы дубликат контакта вместо
// совпадения с уже существующим.
//
// Специально заточено под Казахстан (основная база клиентов Wabio): "8" в
// начале — не код страны, а внутренний междугородний префикс, при дозвоне
// по WhatsApp/международному формату его нужно заменить на код страны "7".
export function normalizeWaId(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '')
  if (digits.length === 11 && digits.startsWith('8')) return `7${digits.slice(1)}`
  if (digits.length === 10) return `7${digits}`
  return digits
}

// Совпадает ли номер контакта с тем, что набрали в поиске: «+7 (700) 123-45-67», «8 700 123 4567» и «7001234567»
// находят один и тот же контакт. Раньше сравнивалась строка как есть, и номер с плюсом или скобками не находился.
export function phoneMatches(waId: string, query: string): boolean {
  const digits = query.replace(/\D/g, '')
  if (digits.length < 3) return false
  if (waId.includes(digits)) return true
  return digits.length >= 10 && waId.includes(normalizeWaId(digits))
}

// Подпись контакта по waId: телефон с плюсом, для Instagram/Telegram-контакта (waId вида ig_.../tg_...) — название канала.
export function phoneLabel(waId: string): string {
  if (waId.startsWith('ig_')) return 'Instagram'
  if (waId.startsWith('tg_')) return 'Telegram'
  return `+${waId}`
}
