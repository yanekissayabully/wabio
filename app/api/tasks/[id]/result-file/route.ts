import { NextRequest } from 'next/server'
import { put, del } from '@vercel/blob'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

const MAX_BYTES = 20 * 1024 * 1024 // 20 МБ — с запасом хватает на скрин/чек/документ

async function requireTask(id: string) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return null
  const task = await db.task.findUnique({ where: { id } })
  if (!task || task.companyId !== dbUser.companyId) return null
  return task
}

// POST (multipart/form-data, поле file): приложить файл-результат к задаче.
// Храним в приватном Vercel Blob (своего объектного хранилища у нас нет —
// см. проект-статус) — наружу файл отдаём только через GET этого же роута.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const task = await requireTask(id)
  if (!task) return Response.json({ error: 'forbidden' }, { status: 403 })

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof Blob)) return Response.json({ error: 'missing_file' }, { status: 400 })
  if (file.size > MAX_BYTES) {
    return Response.json({ error: 'file_too_large', message: 'Файл больше 20 МБ' }, { status: 400 })
  }

  const filename = (file as File).name || 'file'
  const uploaded = await put(`task-results/${id}/${Date.now()}-${filename}`, file, {
    access: 'private',
    contentType: file.type || 'application/octet-stream',
  })

  // Если у задачи уже был прикреплённый файл — удаляем старый, чтобы не
  // копить мусор в хранилище.
  if (task.resultMediaUrl) {
    await del(task.resultMediaUrl).catch(() => {})
  }

  await db.task.update({
    where: { id },
    data: { resultMediaUrl: uploaded.url, resultMediaMimeType: file.type || 'application/octet-stream', resultMediaFilename: filename },
  })

  return Response.json({ ok: true, filename, mimeType: file.type })
}

// GET: отдать прикреплённый файл-результат (авторизация — как у всех наших данных)
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const task = await requireTask(id)
  if (!task || !task.resultMediaUrl) return Response.json({ error: 'not_found' }, { status: 404 })

  const res = await fetch(task.resultMediaUrl, { headers: { Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}` } })
  if (!res.ok || !res.body) return Response.json({ error: 'fetch_failed' }, { status: 502 })

  return new Response(res.body, {
    headers: {
      'Content-Type': task.resultMediaMimeType || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${encodeURIComponent(task.resultMediaFilename || 'file')}"`,
    },
  })
}

// DELETE: убрать прикреплённый файл-результат (не саму задачу)
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const task = await requireTask(id)
  if (!task) return Response.json({ error: 'forbidden' }, { status: 403 })

  if (task.resultMediaUrl) await del(task.resultMediaUrl).catch(() => {})
  await db.task.update({ where: { id }, data: { resultMediaUrl: null, resultMediaMimeType: null, resultMediaFilename: null } })
  return Response.json({ ok: true })
}
