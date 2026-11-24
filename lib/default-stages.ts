import { db } from '@/lib/db'
import { defaultPipeline } from '@/lib/pipelines'

const DEFAULT_STAGES = [
  { name: 'Новая заявка', order: 100 },
  { name: 'Первое касание / Квал', order: 200 },
  { name: 'Подборка отправлена', order: 300 },
  { name: 'Предзаказ', order: 400 },
  { name: 'Счёт выставлен', order: 500 },
  { name: 'Успешно реализовано', order: 600, isWon: true },
  { name: 'Закрыто, не реализовано', order: 700, isLost: true },
]

// Заводится один раз для новой компании при регистрации — дальше этапы
// полностью настраиваемые (добавить/удалить/переставить), это просто стартовый набор.
export async function seedDefaultStages(companyId: string) {
  const existing = await db.pipelineStage.count({ where: { companyId } })
  if (existing > 0) return
  const pipeline = await defaultPipeline(companyId)
  await db.pipelineStage.createMany({ data: DEFAULT_STAGES.map((s) => ({ ...s, companyId, pipelineId: pipeline.id })) })
}
