import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

const GRAPH_VERSION = 'v21.0'

// --- POST: вызывается фронтом сразу после успешного завершения
// WhatsApp Embedded Signup (FB.login с configuration_id).
//
// Компания берётся из сессии залогиненного пользователя (Neon Auth) —
// НЕ из тела запроса, иначе кто угодно мог бы подключить номер к чужой компании.
//
// Фронт присылает нам:
//  - code           — одноразовый код авторизации от FB.login callback
//  - wabaId          — ID WhatsApp Business Account (из postMessage-события Embedded Signup)
//  - phoneNumberId   — ID подключённого номера (из того же postMessage-события)
//
// Мы: 1) меняем code на access_token, 2) подписываем наш вебхук на этот WABA,
// 3) регистрируем номер на Cloud API, 4) подтягиваем display-номер,
// 5) сохраняем WhatsAppAccount за компанией текущего пользователя.
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) {
    return Response.json({ error: 'no_company', message: 'У пользователя нет привязанной компании' }, { status: 400 })
  }

  const body = await req.json().catch(() => null)
  const { code, wabaId, phoneNumberId } = body ?? {}

  if (!code || !wabaId || !phoneNumberId) {
    return Response.json({ error: 'missing_fields', message: 'Нужны code, wabaId, phoneNumberId' }, { status: 400 })
  }

  const appId = process.env.META_APP_ID
  const appSecret = process.env.META_APP_SECRET
  if (!appId || !appSecret) {
    console.error('META_APP_ID / META_APP_SECRET не заданы в окружении')
    return Response.json({ error: 'server_misconfigured' }, { status: 500 })
  }

  // 1) code -> access_token
  const tokenUrl = `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token?client_id=${appId}&client_secret=${appSecret}&code=${encodeURIComponent(code)}`
  const tokenRes = await fetch(tokenUrl)
  const tokenJson = await tokenRes.json()
  if (!tokenRes.ok || !tokenJson.access_token) {
    console.error('Token exchange failed:', tokenJson)
    return Response.json({ error: 'token_exchange_failed', details: tokenJson }, { status: 400 })
  }
  const accessToken: string = tokenJson.access_token

  // 2) подписываем наш вебхук на этот WABA — без этого события клиента к нам не пойдут
  const subRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${wabaId}/subscribed_apps`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!subRes.ok) {
    console.error('Webhook subscribe failed:', await subRes.json().catch(() => null))
  }

  // 3) регистрируем номер на Cloud API — без этого шага отправка сообщений падает
  // с ошибкой "Account not registered" (133010), даже если Embedded Signup прошёл успешно.
  // Если этот шаг не удался — номер нельзя считать по-настоящему подключённым
  // (иначе клиент увидит "подключено", а сообщения будут падать с 133010).
  const twoStepPin = String(Math.floor(100000 + Math.random() * 900000))
  let registrationOk = false
  try {
    const regRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/register`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', pin: twoStepPin }),
    })
    registrationOk = regRes.ok
    if (!regRes.ok) console.warn('Phone registration failed:', await regRes.json().catch(() => null))
  } catch (err) {
    console.warn('Phone registration request error:', err)
  }

  // 4) display-номер для UI (не критично, если не получится)
  let displayPhoneNumber: string | undefined
  try {
    const phoneRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}?fields=display_phone_number`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const phoneJson = await phoneRes.json()
    displayPhoneNumber = phoneJson.display_phone_number
  } catch (err) {
    console.warn('Could not fetch phone number details:', err)
  }

  // Номер уже мог быть подключён (переподключение/повторная авторизация) —
  // не даём чужой компании перехватить чужой WABA через upsert по id.
  const existing = await db.whatsAppAccount.findUnique({ where: { wabaId }, select: { companyId: true } })
  if (existing && existing.companyId !== dbUser.companyId) {
    console.error(`Попытка подключить WABA ${wabaId}, уже принадлежащий другой компании`)
    return Response.json({ error: 'waba_taken', message: 'Этот WhatsApp-аккаунт уже подключён к другой компании в Wabio' }, { status: 409 })
  }

  // 5) сохраняем за компанией текущего пользователя. Если регистрация номера
  // (шаг 3) не удалась — помечаем ERROR, а не ACTIVE, чтобы не показывать
  // клиенту "подключено", когда отправка сообщений на самом деле упадёт.
  const status = registrationOk ? 'ACTIVE' : 'ERROR'
  const account = await db.whatsAppAccount.upsert({
    where: { wabaId },
    update: { phoneNumberId, displayPhoneNumber, accessToken, twoStepPin, status },
    create: { companyId: dbUser.companyId, wabaId, phoneNumberId, displayPhoneNumber, accessToken, twoStepPin, status },
  })

  if (!registrationOk) {
    return Response.json(
      { error: 'registration_failed', message: 'Номер сохранён, но регистрация на Cloud API не удалась — сообщения отправляться не будут. Попробуйте подключить ещё раз.', whatsappAccountId: account.id },
      { status: 502 },
    )
  }

  return Response.json({ ok: true, companyId: dbUser.companyId, whatsappAccountId: account.id, displayPhoneNumber })
}
