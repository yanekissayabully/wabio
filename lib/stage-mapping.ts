// Перенос сделок со старых этапов воронки на новые (AI-генератор CRM ставит свои этапы в воронку, где уже есть сделки).
// Чистые функции без БД — ими пользуется и сервер (lib/ai-setup.ts), и мастер в браузере (предложение по умолчанию).

export type OldStage = { id: string; name: string; isWon: boolean; isLost: boolean }
export type NewStage = { name: string; kind: 'open' | 'won' | 'lost' }

export const stageKey = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '')

// Старый этап → номер нового: то же название; иначе «успешный» → «успешный», «проваленный» → «проваленный»;
// иначе рабочий этап по месту в воронке (первый к первому, последний к последнему).
export function defaultStageMapping(old: OldStage[], plan: NewStage[]): Record<string, number> {
  const byName = new Map<string, number>()
  plan.forEach((s, i) => { if (!byName.has(stageKey(s.name))) byName.set(stageKey(s.name), i) })
  const won = plan.findIndex((s) => s.kind === 'won')
  const lost = plan.findIndex((s) => s.kind === 'lost')
  const open = plan.map((s, i) => (s.kind === 'open' ? i : -1)).filter((i) => i >= 0)
  const oldOpen = old.filter((s) => !s.isWon && !s.isLost)
  const out: Record<string, number> = {}
  for (const s of old) {
    const same = byName.get(stageKey(s.name))
    if (same !== undefined) out[s.id] = same
    else if (s.isWon && won >= 0) out[s.id] = won
    else if (s.isLost && lost >= 0) out[s.id] = lost
    else if (open.length) {
      const k = oldOpen.findIndex((o) => o.id === s.id)
      out[s.id] = open[Math.min(open.length - 1, Math.floor((Math.max(k, 0) * open.length) / Math.max(oldOpen.length, 1)))]
    } else out[s.id] = 0
  }
  return out
}
