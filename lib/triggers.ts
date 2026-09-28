// Общие хелперы условий срабатывания — используются и плоскими правилами
// (lib/automations-engine.ts), и шагами визуальных цепочек (lib/flows-engine.ts),
// чтобы "ключевое слово" и "рабочие часы" считались одинаково в обоих местах.

export type KeywordConfig = { keywords?: string[] }
export type NoReplyConfig = { afterMinutes?: number }
export type OutsideHoursConfig = { startMinute?: number; endMinute?: number; days?: number[] }

export function matchesKeyword(config: KeywordConfig, body: string | null) {
  const keywords = (config.keywords ?? []).map((k) => k.trim().toLowerCase()).filter(Boolean)
  if (keywords.length === 0 || !body) return false
  const text = body.toLowerCase()
  return keywords.some((k) => text.includes(k))
}

export function isOutsideHours(config: OutsideHoursConfig, occurredAt: Date, timezoneOffsetMinutes: number) {
  const start = config.startMinute ?? 0
  const end = config.endMinute ?? 24 * 60
  const days = config.days ?? [0, 1, 2, 3, 4, 5, 6]
  const local = new Date(occurredAt.getTime() + timezoneOffsetMinutes * 60 * 1000)
  const day = local.getUTCDay()
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes()
  if (!days.includes(day)) return true
  return minute < start || minute >= end
}
