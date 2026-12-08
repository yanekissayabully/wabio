import { db } from '@/lib/db'

// Служебные отметки фоновых задач (таблица SystemState): докуда дошла докачка архива, когда слали тревогу и т.п.
export async function getState(key: string): Promise<string | null> {
  return (await db.systemState.findUnique({ where: { key } }))?.value ?? null
}

export async function setState(key: string, value: string) {
  await db.systemState.upsert({ where: { key }, update: { value }, create: { key, value } })
}

export async function clearState(key: string) {
  await db.systemState.deleteMany({ where: { key } })
}
