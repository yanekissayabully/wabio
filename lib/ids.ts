// Сквозные человекочитаемые номера: компания-клиент Wabio → её контакт →
// его сделка. Формат составной, каждый уровень вложен в предыдущий —
// глядя на номер сделки сразу видно, чья она и в какой компании:
//   компания:  W-0007
//   контакт:   W-0007-C-0012
//   сделка:    W-0007-C-0012-D-0034
//
// Специально НЕ хранятся отдельным полем в базе (не потребовалась миграция
// схемы) — считаются на лету как порядковый номер записи по дате создания
// внутри своей группы (компании — среди всех, контакты — внутри своей
// компании, сделки — внутри своего контакта). Это надёжно и стабильно ровно
// потому, что в Wabio нет удаления компаний/контактов/сделок — порядок
// создания никогда не меняется, значит и номер каждой записи не "уезжает"
// при пересчёте. Если в будущем появится удаление — тогда стоит перенести
// нумерацию в постоянное поле с курсором-счётчиком в базе.

export function companyCode(seq: number): string {
  return `W-${String(seq).padStart(4, '0')}`
}

export function contactCode(companySeq: number, contactSeq: number): string {
  return `${companyCode(companySeq)}-C-${String(contactSeq).padStart(4, '0')}`
}

export function dealCode(companySeq: number, contactSeq: number, dealSeq: number): string {
  return `${contactCode(companySeq, contactSeq)}-D-${String(dealSeq).padStart(4, '0')}`
}

type Ranked = { id: string; createdAt: Date | string }

// Присваивает каждой записи её порядковый номер (с 1) внутри группы,
// отсортировав по дате создания. keyFn возвращает ключ группы — например
// companyId для контактов, contactId для сделок; для глобальной нумерации
// (компании) передайте keyFn, всегда возвращающую одну и ту же строку.
export function rankByGroup<T extends Ranked>(items: T[], keyFn: (item: T) => string): Map<string, number> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyFn(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  const result = new Map<string, number>()
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => {
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      return diff !== 0 ? diff : a.id.localeCompare(b.id)
    })
    sorted.forEach((item, i) => result.set(item.id, i + 1))
  }
  return result
}

export function rankGlobally<T extends Ranked>(items: T[]): Map<string, number> {
  return rankByGroup(items, () => 'all')
}
