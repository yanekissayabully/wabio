// Простой, но корректный CSV-writer (экранирование кавычек/запятых/переносов
// строк) + BOM в начале файла, чтобы Excel сразу правильно показывал
// кириллицу — без BOM он норовит открыть UTF-8 файл как cp1251 и превратить
// текст в кракозябры.
function escapeCsvCell(value: unknown): string {
  const s = value == null ? '' : String(value)
  if (/[",\n\r;]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

const BOM = '﻿'

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const body = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')
  return BOM + body
}

export function csvResponse(filename: string, rows: (string | number | null | undefined)[][]) {
  return new Response(toCsv(rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
