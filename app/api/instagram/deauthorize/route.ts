import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { parseSignedRequest } from '@/lib/instagram'

export const runtime = 'nodejs'

// POST: Meta присылает сюда подписанный запрос, когда пользователь удалил приложение в настройках Instagram
// («Сайты и приложения»). Отключаем его аккаунт: переписка остаётся, новые сообщения не принимаются.
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null)
  const signed = form?.get('signed_request')
  const data = typeof signed === 'string' ? parseSignedRequest(signed) : null
  if (!data?.user_id) return Response.json({ error: 'invalid_signature' }, { status: 400 })

  await db.instagramAccount.updateMany({ where: { igUserId: String(data.user_id) }, data: { status: 'DISCONNECTED' } })
  return Response.json({ ok: true })
}
