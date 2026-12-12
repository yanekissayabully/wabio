import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { getAiSettings, getAiUsage, setCompanyApiKey } from '@/lib/ai'

export const runtime = 'nodejs'

const TONES = ['business', 'friendly', 'brief']

// GET: настройки AI и расход за месяц. PUT: изменить (владелец или админ).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const [settings, usage, dealCount] = await Promise.all([getAiSettings(user.companyId), getAiUsage(user.companyId), db.deal.count({ where: { companyId: user.companyId } })])
  // Сам ключ в браузер не отдаём — только признак и последние 4 символа.
  const { apiKey, ...safe } = settings
  return Response.json({ settings: { ...safe, hasOwnKey: !!apiKey }, usage, configured: !!process.env.OPENAI_API_KEY || !!apiKey, platformKey: !!process.env.OPENAI_API_KEY, dealCount })
}

export async function PUT(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  // Свой ключ OpenAI: строка — проверить и сохранить, null — удалить.
  if (body && 'apiKey' in body) {
    const r = await setCompanyApiKey(user.companyId, typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey : null)
    if (!r.ok) return Response.json({ error: 'invalid_key', message: r.message }, { status: 400 })
  }
  const data: { enabled?: boolean; knowledge?: string; tone?: string; autoFill?: boolean } = {}
  if (typeof body?.enabled === 'boolean') data.enabled = body.enabled
  if (typeof body?.autoFill === 'boolean') data.autoFill = body.autoFill
  if (typeof body?.knowledge === 'string') data.knowledge = body.knowledge.slice(0, 4000)
  if (TONES.includes(body?.tone)) data.tone = body.tone
  const { apiKey, ...settings } = await db.aiSettings.upsert({ where: { companyId: user.companyId }, update: data, create: { companyId: user.companyId, ...data } })
  return Response.json({ settings: { ...settings, hasOwnKey: !!apiKey } })
}
