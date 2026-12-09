import { NextRequest } from 'next/server'
import { canManageTeamKey, requirePlatformUser, setTeamApiKey, teamKeyStatus } from '@/lib/sales-call'

export const runtime = 'nodejs'

// Ключ OpenAI команды Wabio для «Созвонов с AI». Видеть статус может любой сотрудник,
// менять — только OWNER/ADMIN. Сам ключ наружу никогда не отдаём, только последние 4 символа.
export async function GET() {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  return Response.json({ ...(await teamKeyStatus()), canManage: canManageTeamKey(me.role) })
}

export async function PUT(req: NextRequest) {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!canManageTeamKey(me.role)) return Response.json({ error: 'forbidden', message: 'Ключ команды меняют только владелец и админы Wabio' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey : ''
  if (!apiKey.trim()) return Response.json({ error: 'invalid', message: 'Вставьте ключ' }, { status: 400 })
  const res = await setTeamApiKey(apiKey, me.email)
  if (!res.ok) return Response.json({ error: 'invalid', message: res.message }, { status: 400 })
  return Response.json(await teamKeyStatus())
}

export async function DELETE() {
  const me = await requirePlatformUser()
  if (!me) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!canManageTeamKey(me.role)) return Response.json({ error: 'forbidden', message: 'Ключ команды меняют только владелец и админы Wabio' }, { status: 403 })
  await setTeamApiKey(null, me.email)
  return Response.json(await teamKeyStatus())
}
