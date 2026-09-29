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
//  - phoneNumberId   — ID подключённого номера (из того же postMessage-события).
//                      Для coexistence Meta его не присылает — резолвим сами
//                      через Graph API по wabaId (см. ниже).
//  - coexistence     — true, если клиент выбрал "остаться в приложении" (WhatsApp
//                      Business App Coexistence), а не полный переезд на Cloud API
//
// Мы: 1) меняем code на access_token, 2) подписываем наш вебхук на этот WABA,
// 3) регистрируем номер на Cloud API (пропускаем для coexistence — номер уже
// зарегистрирован в приложении), 4) подтягиваем display-номер, 5) сохраняем
// WhatsAppAccount за компанией текущего пользователя, 6) для coexistence —
// запрашиваем синхронизацию контактов/истории из приложения (см. app/api/webhook).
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
  const { code, wabaId, coexistence } = body ?? {}
  let phoneNumberId: string | undefined = body?.phoneNumberId

  // Для coexistence Meta не присылает phoneNumberId в postMessage-событии
  // FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING (в отличие от обычного FINISH) —
  // номер там резолвим сами ниже, через Graph API по wabaId.
  if (!code || !wabaId || (!coexistence && !phoneNumberId)) {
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

  // 1.5) Coexistence без phoneNumberId от клиента — достаём его сами: у
  // только что подключённого WABA он всегда ровно один (номер из приложения
  // на телефоне, с которым и проходили Embedded Signup).
  if (!phoneNumberId) {
    try {
      const numbersRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${wabaId}/phone_numbers`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const numbersJson = await numbersRes.json()
      phoneNumberId = numbersJson.data?.[0]?.id
    } catch (err) {
      console.warn('Could not resolve phoneNumberId from wabaId:', err)
    }
    if (!phoneNumberId) {
      return Response.json({ error: 'no_phone_number', message: 'Не нашли номер телефона у этого WhatsApp-аккаунта. Попробуйте подключить ещё раз.' }, { status: 400 })
    }
  }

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
  //
  // Coexistence — исключение: номер уже зарегистрирован в самом приложении
  // WhatsApp Business на телефоне, повторная регистрация на Cloud API тут не
  // нужна и не делается (документация Meta прямо говорит её пропускать).
  let twoStepPin: string | null = null
  let registrationOk = Boolean(coexistence)
  if (!coexistence) {
    twoStepPin = String(Math.floor(100000 + Math.random() * 900000))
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
  const isCoexistence = Boolean(coexistence)
  const account = await db.whatsAppAccount.upsert({
    where: { wabaId },
    update: { phoneNumberId, displayPhoneNumber, accessToken, twoStepPin, status, isCoexistence },
    create: { companyId: dbUser.companyId, wabaId, phoneNumberId, displayPhoneNumber, accessToken, twoStepPin, status, isCoexistence },
  })

  if (!registrationOk) {
    return Response.json(
      { error: 'registration_failed', message: 'Номер сохранён, но регистрация на Cloud API не удалась — сообщения отправляться не будут. Попробуйте подключить ещё раз.', whatsappAccountId: account.id },
      { status: 502 },
    )
  }

  // 6) Coexistence — запрашиваем у Meta синхронизацию контактов и истории
  // переписки из приложения на телефоне (иначе в Wabio будет пусто, пока
  // клиент кому-то не напишет заново). Есть 24 часа на оба запроса — делаем
  // сразу же, best-effort: неудача здесь не должна ронять сам коннект,
  // номер уже подключён и рабочий, историю можно будет запросить повторно.
  if (isCoexistence) {
    for (const syncType of ['smb_app_state_sync', 'history']) {
      try {
        const syncRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/smb_app_data`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messaging_product: 'whatsapp', sync_type: syncType }),
        })
        if (!syncRes.ok) console.warn(`smb_app_data ${syncType} failed:`, await syncRes.json().catch(() => null))
      } catch (err) {
        console.warn(`smb_app_data ${syncType} request error:`, err)
      }
    }
  }

  return Response.json({ ok: true, companyId: dbUser.companyId, whatsappAccountId: account.id, displayPhoneNumber })
}
