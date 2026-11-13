import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { refreshWhatsAppTokens } from '@/lib/whatsapp-tokens'

export const runtime = 'nodejs'
export const maxDuration = 60

// POST { force?: boolean, company?: string } — только администратор платформы. Обменивает истекающие токены
// WhatsApp-номеров на бессрочные (lib/whatsapp-tokens.ts). force — для всех сразу, без проверки срока;
// company — только для одной компании по точному названию (удобно начать с тестовой). Токены в ответ не попадают.
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'forbidden' }, { status: 403 })
  const admin = await db.platformUser.findUnique({ where: { email: session.user.email } })
  if (!admin) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => ({}))
  const out = await refreshWhatsAppTokens({
    force: body?.force === true,
    onlyCompany: typeof body?.company === 'string' ? body.company : undefined,
  })
  return Response.json(out, { status: 'error' in out ? 500 : 200 })
}
