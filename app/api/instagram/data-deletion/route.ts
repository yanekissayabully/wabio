import crypto from 'crypto'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { parseSignedRequest } from '@/lib/instagram'

export const runtime = 'nodejs'

// POST: запрос Meta на удаление данных пользователя (подписанный запрос). Удаляем подключение Instagram-аккаунта
// вместе с его перепиской (сообщения удаляются каскадом) и стираем имена в карточках Instagram-контактов, у которых
// не осталось сообщений. Ответ по требованию Meta: ссылка на страницу статуса и код подтверждения.
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null)
  const signed = form?.get('signed_request')
  const data = typeof signed === 'string' ? parseSignedRequest(signed) : null
  if (!data?.user_id) return Response.json({ error: 'invalid_signature' }, { status: 400 })

  const accounts = await db.instagramAccount.findMany({ where: { igUserId: String(data.user_id) }, select: { id: true, companyId: true } })
  for (const account of accounts) {
    await db.instagramAccount.delete({ where: { id: account.id } })
    await db.contact.updateMany({
      where: { companyId: account.companyId, channel: 'INSTAGRAM', messages: { none: {} } },
      data: { name: null, username: null },
    })
  }

  const code = crypto.randomBytes(8).toString('hex')
  return Response.json({ url: `${process.env.SITE_URL || 'https://wabio.kz'}/data-deletion?code=${code}`, confirmation_code: code })
}
