import { API_URL } from './api'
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

// Подтверждено живым тестом 19.10.2026 (curl против прод-Neon Auth):
// - POST /sign-in/email отдаёт { token } в теле, но это НЕ то значение, которое
//   нужно для cookie — настоящая cookie сессии подписана отдельно и приходит
//   только в заголовке Set-Cookie (сравнили оба значения: разная длина, разный
//   формат). Подписать токен самим нельзя — нужен секрет сервера;
// - поэтому вход идёт не напрямую в Neon, а через свой же сервер
//   (POST /api/mobile/sign-in, см. app/api/mobile/sign-in/route.ts), который
//   читает Set-Cookie на Node и просто отдаёт значение телефону;
// - GET {AUTH_URL}/token с этой cookie в заголовке Cookie — подтверждено,
//   отдаёт { token } (JWT), это уже проверено напрямую.
// Непроверенное: сможет ли React Native реально переслать такой POST через
// authorizedFetch / signIn на устройстве — тест через curl это не показывает,
// нужна первая попытка входа в самом приложении.
export async function signIn(email: string, password: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/mobile/sign-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const body = await res.json().catch(() => null)
  if (!res.ok || !body?.sessionCookie) {
    throw new Error(body?.error === 'sign_in_failed' || !body?.error ? 'Неверный email или пароль' : body.error)
  }
  await setSessionToken(body.sessionCookie)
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
