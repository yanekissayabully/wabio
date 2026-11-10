// Переменные вида {{1}}, {{2}} в теле WABA-шаблона — общая логика для
// клиента (форма ввода значений) и сервера (валидация количества параметров
// перед отправкой в Graph API).
export function extractTemplateVariables(body: string | null | undefined): number[] {
  if (!body) return []
  const found = new Set<number>()
  for (const m of body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)) found.add(Number(m[1]))
  return [...found].sort((a, b) => a - b)
}

// Технический name шаблона Meta принимает только латиницу/цифры/_ — а
// вводить его руками неудобно, когда есть displayName на русском/казахском.
// Транслитерация нужна только чтобы предложить разумный slug по умолчанию,
// не для точности — пользователь всё равно может результат подправить.
const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
  ә: 'a', ғ: 'g', қ: 'k', ң: 'n', ө: 'o', ұ: 'u', ү: 'u', һ: 'h', і: 'i',
}

export function slugifyTemplateName(displayName: string): string {
  const transliterated = displayName
    .toLowerCase()
    .split('')
    .map((ch) => CYRILLIC_TO_LATIN[ch] ?? ch)
    .join('')
  return transliterated.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 512) || `template_${Date.now()}`
}

// Meta принимает в теле шаблона только позиционные {{1}}, {{2}} — именованных
// переменных её API не поддерживает никак. Но менеджеру удобнее писать
// {{Имя}}, {{Номер}} — эта функция при создании шаблона превращает такой
// текст в позиционный (для Meta) и отдельно запоминает подписи по порядку
// первого появления, чтобы потом показывать их вместо голых номеров.
export function parseNamedTemplateBody(rawText: string): { body: string; labels: string[] } {
  const labels: string[] = []
  const positions = new Map<string, number>()
  const body = rawText.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_match, raw) => {
    const label = String(raw).trim()
    if (/^\d+$/.test(label)) return `{{${label}}}`
    let pos = positions.get(label)
    if (!pos) {
      pos = positions.size + 1
      positions.set(label, pos)
      labels.push(label)
    }
    return `{{${pos}}}`
  })
  return { body, labels }
}

// Подсказка значения по подписи переменной из карточки контакта — только
// для чата с одним конкретным получателем (в рассылке на разных людей одно
// угаданное значение подставлять нельзя, там остаётся ручной ввод).
const NAME_LABELS = new Set(['имя', 'name', 'аты', 'клиент', 'customer'])
const PHONE_LABELS = new Set(['номер', 'телефон', 'phone', 'нөмір', 'нөмер'])
const COMPANY_LABELS = new Set(['компания', 'company', 'организация', 'ұйым'])

export function guessAutoFillValue(
  label: string,
  contact: { name?: string | null; waId?: string | null; companyName?: string | null },
): string {
  const l = label.trim().toLowerCase()
  if (NAME_LABELS.has(l)) return contact.name || ''
  if (PHONE_LABELS.has(l)) return contact.waId ? `+${contact.waId}` : ''
  if (COMPANY_LABELS.has(l)) return contact.companyName || ''
  return ''
}

// Персонализация рассылки — значение переменной для каждого получателя
// берётся не одно на всех, а из его собственной карточки контакта/сделки.
// fixed остаётся для случаев без персонализации (как раньше — одно значение
// на всю рассылку). Для полей сделки берётся самая свежая сделка контакта —
// привязки "этот получатель = вот эта конкретная сделка" в рассылке нет.
export type BroadcastVarBinding =
  | { mode: 'fixed'; value: string }
  | { mode: 'contactName' }
  | { mode: 'contactPhone' }
  | { mode: 'contactField'; fieldId: string }
  | { mode: 'dealField'; fieldId: string }

// По подписи переменной ({{Имя}}, {{Номер}}) подсказываем разумный источник
// по умолчанию в форме рассылки — менеджер может тут же поменять на любой
// другой (в том числе на кастомное поле контакта/сделки).
export function guessSourceForLabel(label: string): 'contactName' | 'contactPhone' | 'fixed' {
  const l = label.trim().toLowerCase()
  if (NAME_LABELS.has(l)) return 'contactName'
  if (PHONE_LABELS.has(l)) return 'contactPhone'
  return 'fixed'
}

// Текст шаблона с подставленными значениями ({{1}}, {{2}}… по порядку номеров) — то, что менеджер
// увидит в поле ввода и что клиент получит. Сам шаблон при отправке уходит в Meta с параметрами.
export function renderTemplateBody(body: string | null | undefined, variables: string[]): string {
  let out = body ?? ''
  extractTemplateVariables(body).forEach((n, i) => {
    out = out.replace(new RegExp(`\\{\\{\\s*${n}\\s*\\}\\}`, 'g'), variables[i] ?? '')
  })
  return out
}
