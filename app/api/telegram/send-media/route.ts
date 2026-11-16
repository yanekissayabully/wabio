import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { sendTelegramMediaFromForm } from '@/lib/channel-media'

export const runtime = 'nodejs'
export const maxDuration = 60

// POST (multipart/form-data): contactId, file, caption?, isVoiceNote? — отправляет файл Telegram-клиенту от имени бота
// (или основного аккаунта, если переписка идёт через Telegram Business). Логика — lib/channel-media.ts.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const form = await req.formData().catch(() => null)
  if (!form) return Response.json({ error: 'missing_fields', message: 'Нужна форма с файлом' }, { status: 400 })
  const out = await sendTelegramMediaFromForm(user, form)
  return Response.json(out.body, { status: out.status })
}
