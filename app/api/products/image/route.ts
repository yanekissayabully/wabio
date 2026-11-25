import { NextRequest } from 'next/server'
import { putPublicFile } from '@/lib/public-files'
import { requireAnyUser } from '@/lib/auth/bearer'

export const runtime = 'nodejs'

const MAX_BYTES = 8 * 1024 * 1024 // лимит Meta для фото товара в каталоге
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

// POST (multipart, поле file): фото товара. Ссылка публичная (через /api/files) — фото забирает Meta для каталога WhatsApp.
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
  try {
    const uploaded = await putPublicFile(`products/${user.companyId}/photo.${ext}`, file, file.type)
    return Response.json({ url: uploaded.url })
  } catch (e) {
    console.error('product image upload failed:', e)
    return Response.json({ error: 'storage', message: 'Хранилище не приняло фото, попробуйте ещё раз' }, { status: 502 })
  }
}
