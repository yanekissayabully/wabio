import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

const GRAPH_VERSION = 'v21.0'

async function requirePlatformAdmin() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.platformUser.findUnique({ where: { email: session.user.email } })
}

// POST { companyId } — для администратора платформы: проверяет у Meta, подписано
// ли наше приложение на вебхуки WABA каждого номера компании, и подписывает
// заново. Нужно, когда клиент подключён ("ACTIVE"), а сообщения в Wabio не
// приходят: при подключении ошибка подписки только логировалась. Токены в
// ответ не попадают.
export async function POST(req: NextRequest) {
  const admin = await requirePlatformAdmin()
  if (!admin) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const companyId: string | undefined = body?.companyId
  if (!companyId) return Response.json({ error: 'missing_companyId' }, { status: 400 })

  const accounts = await db.whatsAppAccount.findMany({ where: { companyId } })
  const results = []
  for (const a of accounts) {
    if (!a.accessToken) {
      results.push({ wabaId: a.wabaId, error: 'no_access_token' })
      continue
    }
    const headers = { Authorization: `Bearer ${a.accessToken}` }
    const call = async (url: string, init?: RequestInit) => {
      const res = await fetch(url, { ...init, headers })
      return { httpStatus: res.status, body: await res.json().catch(() => null) }
    }
    const subUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${a.wabaId}/subscribed_apps`
    const before = await call(subUrl)
    const subscribe = await call(subUrl, { method: 'POST' })
    const after = await call(subUrl)
    const phone = await call(
      `https://graph.facebook.com/${GRAPH_VERSION}/${a.phoneNumberId}?fields=display_phone_number,status,platform_type,webhook_configuration`,
    )
    results.push({ wabaId: a.wabaId, phoneNumberId: a.phoneNumberId, before, subscribe, after, phone })
  }
  return Response.json({ results })
}
