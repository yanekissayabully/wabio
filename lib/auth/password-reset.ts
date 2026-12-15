// Сброс пароля по 6-значному коду из письма. Письмо и сам код — на стороне Neon Auth (плагин email-otp).
// Ходим в Neon Auth напрямую, а не через auth.emailOtp.resetPassword: в пакете 0.5.0-beta у этого метода указан
// путь email-otp/passcode, которого на сервере нет (404). Рабочий путь — email-otp/reset-password.

const TIMEOUT_MS = 15_000

type AuthReply = { ok: boolean; status: number; code: string | null; cookie: string }

async function post(path: string, body: unknown, origin: string, cookie = ''): Promise<AuthReply> {
  const base = process.env.NEON_AUTH_BASE_URL
  if (!base) throw new Error('NEON_AUTH_BASE_URL не задан')
  const res = await fetch(`${base.replace(/\/$/, '')}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, 'x-neon-auth-proxy': 'nextjs', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await res.json().catch(() => null)
  return {
    ok: res.ok,
    status: res.status,
    code: typeof data?.code === 'string' ? data.code : null,
    cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '),
  }
}

// Neon Auth отвечает успехом и для незнакомого адреса — так по форме нельзя узнать, у кого есть аккаунт.
export const sendResetCode = (email: string, origin: string) => post('email-otp/request-password-reset', { email }, origin)

export const resetPasswordWithCode = (email: string, otp: string, password: string, origin: string) =>
  post('email-otp/reset-password', { email, otp, password }, origin)

// После смены пароля закрываем все прежние входы: если пароль сбрасывают из-за чужого доступа, старая сессия не должна
// остаться живой. Neon Auth сам этого не делает (настройка по умолчанию выключена). Отзыв требует сессии, поэтому
// входим новым паролем временно и закрываем всё, включая этот вход; обычный вход вызывающий делает следом.
export async function revokeAllSessions(email: string, password: string, origin: string): Promise<boolean> {
  const signIn = await post('sign-in/email', { email, password }, origin)
  if (!signIn.ok || !signIn.cookie) return false
  return (await post('revoke-sessions', {}, origin, signIn.cookie)).ok
}
