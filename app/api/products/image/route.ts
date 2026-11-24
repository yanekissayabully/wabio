import { NextRequest } from 'next/server'
import { put } from '@vercel/blob'
import { requireAnyUser } from '@/lib/auth/bearer'

export const runtime = 'nodejs'

const MAX_BYTES = 8 * 1024 * 1024 // лимит Meta для фото товара в каталоге
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

// POST (multipart, поле file): фото товара. Публичная ссылка — фото видят клиенты в каталоге WhatsApp и на счетах.
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof Blob)) return Response.json({ error: 'missing_file', message: 'Выберите фото' }, { status: 400 })
  if (!TYPES.includes(file.type)) return Response.json({ error: 'bad_type', message: 'Нужно фото JPG или PNG' }, { status: 400 })
  if (file.size > MAX_BYTES) return Response.json({ error: 'too_large', message: 'Фото больше 8 МБ' }, { status: 400 })
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const uploaded = await put(`products/${user.companyId}/photo.${ext}`, file, { access: 'public', addRandomSuffix: true, contentType: file.type })
  return Response.json({ url: uploaded.url })
}
