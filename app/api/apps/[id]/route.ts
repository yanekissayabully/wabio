import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { appSummary, normalizeManifest, saveVersion } from '@/lib/mini-apps'

export const runtime = 'nodejs'

async function load(req: NextRequest, params: Promise<{ id: string }>) {
  const user = await requireAnyUser(req)
  if (!user) return { error: Response.json({ error: 'unauthorized' }, { status: 401 }) }
  const { id } = await params
  const app = await db.miniApp.findUnique({ where: { id } })
  if (!app || app.companyId !== user.companyId) return { error: Response.json({ error: 'not_found' }, { status: 404 }) }
  return { user, app }
}
const canManage = (role: string) => role === 'OWNER' || role === 'ADMIN'

// GET: приложение и история версий.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load(req, params)
  if ('error' in r) return r.error
  const [versions, recordCount] = await Promise.all([
    db.miniAppVersion.findMany({ where: { appId: r.app.id }, orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, prompt: true, createdAt: true } }),
    db.miniAppRecord.count({ where: { appId: r.app.id } }),
  ])
  return Response.json({ app: appSummary(r.app, recordCount), versions })
}

// PATCH { name?, icon?, isPublic?, restoreVersionId? }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load(req, params)
  if ('error' in r) return r.error
  if (!canManage(r.user.role)) return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)

  if (typeof body?.restoreVersionId === 'string') {
    const v = await db.miniAppVersion.findUnique({ where: { id: body.restoreVersionId } })
    if (!v || v.appId !== r.app.id) return Response.json({ error: 'not_found' }, { status: 404 })
    const app = await saveVersion(r.app, { html: v.html, manifest: normalizeManifest(v.manifest) }, 'Откат к прошлой версии')
    return Response.json({ app: appSummary(app) })
  }

  const data: { name?: string; icon?: string; isPublic?: boolean } = {}
  if (typeof body?.name === 'string' && body.name.trim()) data.name = body.name.trim().slice(0, 60)
  if (typeof body?.icon === 'string' && body.icon.trim()) data.icon = body.icon.trim().slice(0, 8)
  if (typeof body?.isPublic === 'boolean') data.isPublic = body.isPublic
  const app = await db.miniApp.update({ where: { id: r.app.id }, data })
  return Response.json({ app: appSummary(app) })
}

// DELETE: приложение вместе с его записями и версиями.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load(req, params)
  if ('error' in r) return r.error
  if (!canManage(r.user.role)) return Response.json({ error: 'forbidden' }, { status: 403 })
  await db.miniApp.delete({ where: { id: r.app.id } })
  return Response.json({ ok: true })
}
