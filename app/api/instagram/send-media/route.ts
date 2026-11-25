import { NextRequest } from 'next/server'
import { putPublicFile, deletePublicFile } from '@/lib/public-files'
import { requireAnyUser } from '@/lib/auth/bearer'
import { sendInstagramMediaFromForm } from '@/lib/channel-media'

export const runtime = 'nodejs'
export const maxDuration = 60

// POST (multipart/form-data): contactId, file — отправляет вложение Instagram-клиенту (фото, видео, аудио, PDF).
// Файл кладётся в хранилище по публичной ссылке, которую берёт Instagram. Логика — lib/channel-media.ts.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const form = await req.formData().catch(() => null)
  if (!form) return Response.json({ error: 'missing_fields', message: 'Нужна форма с файлом' }, { status: 400 })
  const out = await sendInstagramMediaFromForm(user, form, {
    // Хранилище приватное: файл кладём приватно и отдаём Instagram по нашей публичной ссылке /api/files/…
    put: async (path, body, opts) => putPublicFile(path, body, opts.contentType),
    del: (url) => deletePublicFile(url),
  })
  return Response.json(out.body, { status: out.status })
}
