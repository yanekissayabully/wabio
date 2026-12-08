import type { Locale } from './translations'
import { PHRASES } from './phrases.data'

// Перевод по русскому тексту: tr('Сохранить') → 'Сақтау' / 'Save'.
// Так переведены панели, где строки жили прямо в разметке, и ошибки, которые
// сервер присылает по-русски. Нет перевода — показываем русский, ничего не ломается.

// Сервер присылает уже подставленный текст («Не больше 20 приложений…»), а в словаре он
// лежит шаблоном «Не больше {0} приложений…». Такие ключи один раз превращаем в регулярки.
let patterns: { re: RegExp; kk: string; en: string }[] | null = null
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function getPatterns() {
  if (patterns) return patterns
  patterns = []
  for (const [key, [kk, en]] of Object.entries(PHRASES)) {
    if (!/\{\d\}/.test(key)) continue
    // Ключ из одних подстановок и пробелов поймал бы любой текст — такие пропускаем.
    if (!/[Ѐ-ӿ]/.test(key.replace(/\{\d\}/g, ''))) continue
    const order: number[] = []
    const body = key.split(/(\{\d\})/).map((part) => {
      const m = part.match(/^\{(\d)\}$/)
      if (!m) return escape(part)
      order.push(Number(m[1]))
      return '([\\s\\S]+?)'
    }).join('')
    const re = new RegExp('^' + body + '$')
    // Подстановки в переводе нумеруем по их месту в русском ключе.
    patterns.push({ re: Object.assign(re, { order }), kk, en })
  }
  return patterns
}

const cache = new Map<string, [string, string] | null>()
function lookup(ru: string): [string, string] | null {
  const hit = PHRASES[ru]
  if (hit) return hit
  if (ru.length > 400 || !/[Ѐ-ӿ]/.test(ru)) return null
  if (cache.has(ru)) return cache.get(ru)!
  let found: [string, string] | null = null
  for (const p of getPatterns()) {
    const m = ru.match(p.re)
    if (!m) continue
    const order = (p.re as RegExp & { order: number[] }).order
    const vals: string[] = []
    order.forEach((idx, i) => { vals[idx] = m[i + 1] })
    const fill = (s: string) => s.replace(/\{(\d)\}/g, (x, i) => vals[Number(i)] ?? x)
    found = [fill(p.kk), fill(p.en)]
    break
  }
  if (cache.size > 500) cache.clear()
  cache.set(ru, found)
  return found
}

export function translatePhrase(ru: string | null | undefined, locale: Locale, args: unknown[] = []): string {
  if (ru == null) return ''
  let s = ru
  if (locale !== 'ru') {
    const hit = lookup(ru)
    if (hit) s = locale === 'kk' ? hit[0] : hit[1]
  }
  return args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < args.length ? String(args[Number(i)]) : m)) : s
}
