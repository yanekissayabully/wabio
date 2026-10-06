import { getSessionToken, setJwt, setSessionToken } from './session'

// Адрес Neon Auth для мобильной сборки. Специально без значения по умолчанию:
// dev-сборка не должна тихо входить в боевую авторизацию.
const AUTH_URL = process.env.EXPO_PUBLIC_NEON_AUTH_URL

// Имя cookie сессии Neon Auth (см. @neondatabase/auth: __Secure-neon-auth.session_token)
const SESSION_COOKIE = '__Secure-neon-auth.session_token'

function requireAuthUrl(): string {
  if (!AUTH_URL) throw new Error('EXPO_PUBLIC_NEON_AUTH_URL не задан в mobile/.env.local')
  return AUTH_URL
}

// ВНИМАНИЕ: этот обмен пока не проверен живьём. Нужен рабочий Neon Auth на dev.
// Предположения, которые надо подтвердить на первом тесте:
// 1) POST /sign-in/email возвращает { token } в теле ответа;
// 2) GET /token с cookie сессии возвращает { token } — это и есть JWT;
// 3) React Native позволяет задать заголовок Cookie вручную.
export async function signIn(email: string, password: string): Promise<void> {
  const base = requireAuthUrl()
  const res = await fetch(`${base}/sign-in/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const body = await res.json().catch(() => null)
  if (!res.ok || !body?.token) {
    throw new Error(body?.message ?? 'Неверный email или пароль')
  }
  await setSessionToken(body.token)
  await refreshJwt()
}

// Берёт свежий JWT по сохранённой сессии. Вызывается при входе и при 401 из API.
export async function refreshJwt(): Promise<string | null> {
  const base = requireAuthUrl()
  const session = await getSessionToken()
  if (!session) return null
  const res = await fetch(`${base}/token`, {
    headers: { Cookie: `${SESSION_COOKIE}=${session}` },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok || !body?.token) {
    await setJwt(null)
    return null
  }
  await setJwt(body.token)
  return body.token
}

export async function signOut(): Promise<void> {
  const base = AUTH_URL
  const session = await getSessionToken()
  if (base && session) {
    await fetch(`${base}/sign-out`, {
      method: 'POST',
      headers: { Cookie: `${SESSION_COOKIE}=${session}` },
    }).catch(() => null)
  }
  await setSessionToken(null)
  await setJwt(null)
}
