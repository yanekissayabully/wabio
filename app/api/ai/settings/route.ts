import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { getAiSettings, getAiUsage } from '@/lib/ai'

export const runtime = 'nodejs'

const TONES = ['business', 'friendly', 'brief']

// GET: настройки AI и расход за месяц. PUT: изменить (владелец или админ).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const [settings, usage] = await Promise.all([getAiSettings(user.companyId), getAiUsage(user.companyId)])
  return Response.json({ settings, usage, configured: !!process.env.OPENAI_API_KEY })
}

export async function PUT(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const data: { enabled?: boolean; knowledge?: string; tone?: string } = {}
  if (typeof body?.enabled === 'boolean') data.enabled = body.enabled
  if (typeof body?.knowledge === 'string') data.knowledge = body.knowledge.slice(0, 4000)
  if (TONES.includes(body?.tone)) data.tone = body.tone
  const settings = await db.aiSettings.upsert({ where: { companyId: user.companyId }, update: data, create: { companyId: user.companyId, ...data } })
  return Response.json({ settings })
}
