// Этапы всех воронок одним списком (фильтры выгрузки, импорта, рассылки). Одинаковые этапы («В работе») в разных
// воронках различаем подписью «Воронка → Этап»; порядок — как воронки и этапы идут на доске.
type RawStage = { id: string; name: string; pipelineId?: string | null; order?: number }
type RawPipeline = { id: string; name: string }

export function labelStages(stages: RawStage[], pipelines: RawPipeline[] = []): { id: string; name: string }[] {
  const pIndex = new Map(pipelines.map((p, i) => [p.id, i]))
  const pName = new Map(pipelines.map((p) => [p.id, p.name]))
  const sorted = [...stages].sort((a, b) => (pIndex.get(a.pipelineId ?? '') ?? 0) - (pIndex.get(b.pipelineId ?? '') ?? 0) || (a.order ?? 0) - (b.order ?? 0))
  return sorted.map((s) => {
    const p = s.pipelineId ? pName.get(s.pipelineId) : undefined
    return { id: s.id, name: pipelines.length > 1 && p ? `${p} → ${s.name}` : s.name }
  })
}
