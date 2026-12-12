// Типы доп. полей сделки и контакта и приведение значений к одному виду — общее для API, карточки и AI-заполнения.
// Значение всегда хранится строкой (DealCustomValue.value / ContactCustomValue.value):
//  TEXT — как есть; NUMBER — число; DATE — ГГГГ-ММ-ДД; SELECT — один из вариантов поля;
//  BOOLEAN — «true» / «false»; PHONE — +7XXXXXXXXXX (казахстанские номера приводим к +7); TIME — «13:00» или «13:00–13:30».

export const FIELD_TYPES = ['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN', 'PHONE', 'TIME'] as const
export type FieldTypeName = (typeof FIELD_TYPES)[number]

export const isFieldType = (v: unknown): v is FieldTypeName => typeof v === 'string' && (FIELD_TYPES as readonly string[]).includes(v)

// Варианты списка: массив строк или текст «по одному на строку / через запятую». Без пустых и повторов, до 50.
export function parseOptions(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[\n,;]/) : []
  return [...new Set(list.map((o) => String(o ?? '').trim().slice(0, 100)).filter(Boolean))].slice(0, 50)
}

export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 11 && (digits.startsWith('8') || digits.startsWith('7'))) return `+7${digits.slice(1)}`
  if (digits.length === 10 && digits.startsWith('7')) return `+7${digits}`
  if (digits.length >= 10 && digits.length <= 15) return `+${digits}`
  return null
}

// «13:00», «13.00 - 13:30», «с 13 до 14» → «13:00» / «13:00–13:30».
export function normalizeTime(raw: string): string | null {
  const times = [...raw.matchAll(/(\d{1,2})(?:[:.](\d{2}))?/g)]
    .map((m) => [Number(m[1]), Number(m[2] ?? 0)] as const)
    .filter(([h, m]) => h <= 23 && m <= 59)
    .slice(0, 2)
    .map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
  if (!times.length) return null
  return times.join('–')
}

const TRUE = ['true', 'да', 'yes', 'иә', '1', 'ok']
const FALSE = ['false', 'нет', 'no', 'жоқ', '0']

// null — значение не подходит под тип (не сохраняем / не предлагаем).
export function normalizeFieldValue(type: string, raw: unknown, options: string[] = []): string | null {
  const v = String(raw ?? '').trim()
  if (!v) return null
  switch (type) {
    case 'NUMBER': {
      const n = Number(v.replace(/[\s ₸]/g, '').replace(',', '.'))
      return Number.isFinite(n) ? String(n) : null
    }
    case 'DATE':
      return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : null
    case 'SELECT':
      return options.find((o) => o.trim().toLowerCase() === v.toLowerCase()) ?? null
    case 'BOOLEAN': {
      const low = v.toLowerCase()
      return TRUE.includes(low) ? 'true' : FALSE.includes(low) ? 'false' : null
    }
    case 'PHONE':
      return normalizePhone(v)
    case 'TIME':
      return normalizeTime(v)
    default:
      return v.replace(/\s+/g, ' ').slice(0, 500)
  }
}

// Поле или группа видны в воронке: пустой список — во всех воронках.
export const visibleInPipeline = (pipelineIds: string[] | null | undefined, pipelineId: string | null | undefined) =>
  !pipelineIds?.length || !pipelineId || pipelineIds.includes(pipelineId)
