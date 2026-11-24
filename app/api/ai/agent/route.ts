import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { getAgent, sanitizeAgent, saveAgent } from '@/lib/ai-agent'

export const runtime = 'nodejs'

const canManage = (role: string) => role === 'OWNER' || role === 'ADMIN'

// GET: настройки AI-продавца и что ещё нужно для хорошей работы (знания о компании, ответы за неделю).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!canManage(user.role)) return Response.json({ error: 'forbidden' }, { status: 403 })
  const weekAgo = new Date(Date.now() - 7 * 86_400_000)
  const [agent, settings, replies, chats, apps] = await Promise.all([
    getAgent(user.companyId),
    db.aiSettings.findUnique({ where: { companyId: user.companyId }, select: { knowledge: true } }),
    db.message.count({ where: { companyId: user.companyId, aiGenerated: true, createdAt: { gte: weekAgo } } }),
    db.message.groupBy({ by: ['contactId'], where: { companyId: user.companyId, aiGenerated: true, createdAt: { gte: weekAgo } } }).then((r) => r.length),
    db.miniApp.count({ where: { companyId: user.companyId, isPublic: true } }),
  ])
  return Response.json({ agent, hasKnowledge: !!settings?.knowledge?.trim(), stats: { replies, chats }, publicApps: apps })
}

// PUT: сохранить настройки целиком.
export async function PUT(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!canManage(user.role)) return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return Response.json({ error: 'invalid' }, { status: 400 })
  const cfg = sanitizeAgent(body as Record<string, unknown>)
  if (cfg.scheduleMode !== 'always' && cfg.intervals.length === 0) {
    return Response.json({ error: 'invalid', message: 'Добавьте хотя бы один интервал времени' }, { status: 400 })
  }
  if (cfg.enabled && cfg.channels.length === 0) return Response.json({ error: 'invalid', message: 'Выберите хотя бы один канал' }, { status: 400 })
  return Response.json({ agent: await saveAgent(user.companyId, cfg) })
}
