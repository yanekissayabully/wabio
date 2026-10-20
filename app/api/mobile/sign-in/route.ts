import { NextRequest } from 'next/server'

export const runtime = 'nodejs'

// Прокси входа для мобильного приложения. Делает то же, что и браузер при входе
// на сайте, но на сервере — потому что нам нужна именно ПОДПИСАННАЯ cookie сессии
// из заголовка Set-Cookie, а не поле `token` из тела ответа Neon Auth (это два
// разных значения, подтверждено живым тестом 19.10.2026 — см. wabio-project-status.md).
// В браузере/React Native читать Set-Cookie из ответа ненадёжно (это response-заголовок,
// доступ к которому обычно закрыт), поэтому читаем его здесь, в Node, где это
// обычный fetch без таких ограничений, и просто отдаём значение телефону в JSON.
const SESSION_COOKIE = '__Secure-neon-auth.session_token'

export async function POST(req: NextRequest) {
  const base = process.env.NEON_AUTH_BASE_URL
  if (!base) return Response.json({ error: 'auth_not_configured' }, { status: 500 })

  const body = await req.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!email || !password) {
    return Response.json({ error: 'missing_fields' }, { status: 400 })
  }

  // Neon Auth проверяет Origin (защита от CSRF) и у себя в доверенных —
  // только наш сайт. Серверный fetch его сам не ставит (в отличие от
  // браузера на сайте), поэтому передаём явно — без этого вход для
  // мобильного приложения падал с 403 "Missing or null Origin"
  // (обнаружено 20.10.2026).
  const siteOrigin = new URL(req.url).origin
  const res = await fetch(`${base}/sign-in/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: siteOrigin },
    body: JSON.stringify({ email, password }),
  })
  const upstream = await res.json().catch(() => null)
  if (!res.ok) {
    return Response.json({ error: upstream?.message ?? 'sign_in_failed' }, { status: res.status })
  }

  const setCookie = res.headers.get('set-cookie') ?? ''
  const match = new RegExp(`${SESSION_COOKIE}=([^;]+)`).exec(setCookie)
  if (!match) {
    // Если сюда дошли — Neon Auth поменял формат ответа, надо смотреть заново.
    return Response.json({ error: 'no_session_cookie' }, { status: 502 })
  }

  return Response.json({ sessionCookie: decodeURIComponent(match[1]) })
}
