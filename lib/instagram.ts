import crypto from 'crypto'
import { db } from '@/lib/db'

// Instagram Direct через "Instagram API with Instagram Login" (Business Login):
// не нужна привязка к Facebook-странице, достаточно профессионального аккаунта
// Instagram (Business или Creator). Токен живёт 60 дней и продлевается cron'ом.
//
// Что нужно в приложении Meta (один раз): продукт Instagram → Business Login,
// redirect URI = INSTAGRAM_REDIRECT_URI, webhook на /api/webhook/instagram с полем
// messages, права instagram_business_basic и instagram_business_manage_messages.
// Для чужих аккаунтов — Advanced Access (App Review) и Business Verification.
const API_HOST = 'https://api.instagram.com'
const GRAPH_HOST = 'https://graph.instagram.com'
const VERSION = process.env.INSTAGRAM_GRAPH_VERSION || 'v27.0'
const SCOPES = 'instagram_business_basic,instagram_business_manage_messages'

// Instagram-контакт хранится с waId "ig_<IGSID>" — префикс гарантирует, что такой id
// никогда не примут за телефон (рассылки и боты работают только по WhatsApp-контактам).
export const IG_PREFIX = 'ig_'
export const igWaId = (igsid: string) => `${IG_PREFIX}${igsid}`
export const isInstagramWaId = (waId: string) => waId.startsWith(IG_PREFIX)
export const igsidFromWaId = (waId: string) => waId.slice(IG_PREFIX.length)

// Окно ответа: 24 часа с последнего сообщения клиента. (Для 7 дней нужен тег
// HUMAN_AGENT — его синтаксис в документации не нашли, пока не используем.)
export const IG_WINDOW_MS = 24 * 60 * 60 * 1000

export function instagramConfig() {
  const appId = process.env.INSTAGRAM_APP_ID
  const appSecret = process.env.INSTAGRAM_APP_SECRET
  if (!appId || !appSecret) return null
  return {
    appId,
    appSecret,
    redirectUri: process.env.INSTAGRAM_REDIRECT_URI || 'https://wabio.kz/api/instagram/callback',
  }
}

// --- state: подписанный параметр OAuth, привязывает возврат к конкретному
// пользователю и компании (защита от подмены, CSRF). Живёт 15 минут.
export function signState(data: { userId: string; companyId: string }, secret: string): string {
  const body = Buffer.from(JSON.stringify({ ...data, t: Date.now(), n: crypto.randomBytes(6).toString('hex') })).toString('base64url')
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${sig}`
}

export function verifyState(state: string, secret: string): { userId: string; companyId: string } | null {
  const [body, sig] = state.split('.')
  if (!body || !sig) return null
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url')
  if (expected.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString())
    if (typeof data.t !== 'number' || Date.now() - data.t > 15 * 60 * 1000) return null
    return { userId: String(data.userId), companyId: String(data.companyId) }
  } catch {
    return null
  }
}

export function buildAuthorizeUrl(cfg: NonNullable<ReturnType<typeof instagramConfig>>, state: string): string {
  const q = new URLSearchParams({
    client_id: cfg.appId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: SCOPES,
    state,
  })
  return `https://www.instagram.com/oauth/authorize?${q}`
}

type Result<T> = ({ ok: true } & T) | { ok: false; error: string }

async function json(res: Response) {
  return res.json().catch(() => null)
}
function errText(j: any, res: Response) {
  return j?.error_message || j?.error?.message || j?.error_description || `HTTP ${res.status}`
}

// code -> короткий токен (1 час)
export async function exchangeCode(cfg: NonNullable<ReturnType<typeof instagramConfig>>, code: string): Promise<Result<{ token: string; userId: string }>> {
  const res = await fetch(`${API_HOST}/oauth/access_token`, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: cfg.appId,
      client_secret: cfg.appSecret,
      grant_type: 'authorization_code',
      redirect_uri: cfg.redirectUri,
      code,
    }),
    signal: AbortSignal.timeout(10000),
  })
  const j = await json(res)
  const item = j?.data?.[0] ?? j
  if (!res.ok || !item?.access_token) return { ok: false, error: errText(j, res) }
  return { ok: true, token: String(item.access_token), userId: String(item.user_id ?? '') }
}

// короткий токен -> долгий (60 дней)
export async function toLongLived(cfg: NonNullable<ReturnType<typeof instagramConfig>>, shortToken: string): Promise<Result<{ token: string; expiresIn: number }>> {
  const q = new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: cfg.appSecret, access_token: shortToken })
  const res = await fetch(`${GRAPH_HOST}/access_token?${q}`, { signal: AbortSignal.timeout(10000) })
  const j = await json(res)
  if (!res.ok || !j?.access_token) return { ok: false, error: errText(j, res) }
  return { ok: true, token: String(j.access_token), expiresIn: Number(j.expires_in) || 60 * 24 * 3600 }
}

export async function refreshToken(token: string): Promise<Result<{ token: string; expiresIn: number }>> {
  const q = new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token })
  const res = await fetch(`${GRAPH_HOST}/refresh_access_token?${q}`, { signal: AbortSignal.timeout(10000) })
  const j = await json(res)
  if (!res.ok || !j?.access_token) return { ok: false, error: errText(j, res) }
  return { ok: true, token: String(j.access_token), expiresIn: Number(j.expires_in) || 60 * 24 * 3600 }
}

// id и имя профессионального аккаунта (user_id — это id, который используется в /<id>/messages)
export async function getMe(token: string): Promise<Result<{ igUserId: string; username: string | null }>> {
  const res = await fetch(`${GRAPH_HOST}/${VERSION}/me?fields=user_id,username`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  })
  const j = await json(res)
  const id = j?.user_id ?? j?.id
  if (!res.ok || !id) return { ok: false, error: errText(j, res) }
  return { ok: true, igUserId: String(id), username: j?.username ? String(j.username) : null }
}

// Без подписки Instagram не пришлёт нам сообщения этого аккаунта.
export async function subscribeWebhooks(igUserId: string, token: string): Promise<Result<{}>> {
  const res = await fetch(`${GRAPH_HOST}/${VERSION}/${igUserId}/subscribed_apps?subscribed_fields=messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  })
  const j = await json(res)
  if (!res.ok || j?.success === false) return { ok: false, error: errText(j, res) }
  return { ok: true }
}

type SendAccount = { igUserId: string; accessToken: string }

export async function sendInstagramText(account: SendAccount, igsid: string, text: string): Promise<Result<{ mid: string | undefined }>> {
  const res = await fetch(`${GRAPH_HOST}/${VERSION}/${account.igUserId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${account.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipient: { id: igsid }, message: { text } }),
    signal: AbortSignal.timeout(15000),
  })
  const j = await json(res)
  if (!res.ok) return { ok: false, error: errText(j, res) }
  return { ok: true, mid: j?.message_id ? String(j.message_id) : undefined }
}

// Что Instagram принимает во вложениях (по документации Meta) и лимиты по размеру.
export const IG_MEDIA_RULES = {
  image: { mimes: ['image/jpeg', 'image/png'], maxBytes: 8 * 1024 * 1024 },
  video: { mimes: ['video/mp4', 'video/ogg', 'video/x-msvideo', 'video/quicktime', 'video/webm'], maxBytes: 25 * 1024 * 1024 },
  audio: { mimes: ['audio/aac', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/wav', 'audio/x-wav', 'audio/vnd.wave'], maxBytes: 25 * 1024 * 1024 },
  file: { mimes: ['application/pdf'], maxBytes: 25 * 1024 * 1024 },
} as const
export type IgMediaKind = keyof typeof IG_MEDIA_RULES

// Instagram берёт файл по публичной ссылке (загрузки байтами в этом API нет), поэтому файл перед
// отправкой кладётся в хранилище (Vercel Blob) — см. /api/instagram/send-media.
export async function sendInstagramMedia(account: SendAccount, igsid: string, kind: IgMediaKind, url: string): Promise<Result<{ mid: string | undefined }>> {
  // Для картинок в документации массив attachments, для остальных — одиночный attachment.
  const message = kind === 'image' ? { attachments: [{ type: 'image', payload: { url } }] } : { attachment: { type: kind, payload: { url } } }
  const res = await fetch(`${GRAPH_HOST}/${VERSION}/${account.igUserId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${account.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipient: { id: igsid }, message }),
    signal: AbortSignal.timeout(30000),
  })
  const j = await json(res)
  if (!res.ok) return { ok: false, error: errText(j, res) }
  return { ok: true, mid: j?.message_id ? String(j.message_id) : undefined }
}

// Имя и username собеседника. В документации этого запроса для Instagram Login
// не нашли — пробуем, и при любой неудаче работаем без имени (покажем "Instagram").
export async function fetchProfile(token: string, igsid: string): Promise<{ name: string | null; username: string | null }> {
  try {
    const res = await fetch(`${GRAPH_HOST}/${VERSION}/${igsid}?fields=name,username`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(6000),
    })
    const j = await json(res)
    if (!res.ok) return { name: null, username: null }
    return { name: j?.name ? String(j.name) : null, username: j?.username ? String(j.username) : null }
  } catch {
    return { name: null, username: null }
  }
}

// Подпись вебхука: HMAC-SHA256 тела секретом приложения. Какой именно секрет у
// Instagram-вебхука (Instagram App Secret или секрет основного приложения), в
// документации не уточнено — принимаем любой из двух настроенных.
export function verifyWebhookSignature(raw: string, header: string | null): boolean {
  if (!header) return false
  const secrets = [process.env.INSTAGRAM_APP_SECRET, process.env.META_APP_SECRET].filter((s): s is string => !!s)
  return secrets.some((secret) => {
    const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex')
    return expected.length === header.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(header))
  })
}

export type IgInbound = {
  igUserId: string // наш аккаунт (entry.id)
  echo: boolean // true — сообщение отправлено с нашей стороны (например, из приложения Instagram)
  peerId: string // IGSID собеседника
  mid: string
  text: string | null
  attachments: { type: string; url: string | null }[]
  timestampMs: number
}

// Из тела вебхука достаём только обычные сообщения (входящие и эхо); реакции,
// прочтения, удаления и служебное пропускаем.
export function parseWebhook(payload: any): IgInbound[] {
  if (payload?.object !== 'instagram') return []
  const out: IgInbound[] = []
  for (const entry of payload.entry ?? []) {
    const igUserId = String(entry.id ?? '')
    for (const ev of entry.messaging ?? []) {
      const m = ev?.message
      if (!m?.mid || m.is_deleted) continue
      const echo = m.is_echo === true || String(ev.sender?.id) === igUserId
      const peerId = String(echo ? ev.recipient?.id : ev.sender?.id)
      if (!peerId || peerId === igUserId) continue
      out.push({
        igUserId,
        echo,
        peerId,
        mid: String(m.mid),
        text: typeof m.text === 'string' ? m.text : null,
        attachments: (m.attachments ?? []).map((a: any) => ({ type: String(a?.type ?? 'file'), url: a?.payload?.url ? String(a.payload.url) : null })),
        timestampMs: Number(ev.timestamp) || Date.now(),
      })
    }
  }
  return out
}

// Cron: токены живут 60 дней — продлеваем те, у которых осталось меньше 10 дней.
// Если продлить не удалось и токен уже истёк — помечаем аккаунт ERROR (клиент увидит
// и подключит заново). Не бросает.
export async function refreshExpiringTokens() {
  let refreshed = 0
  let failed = 0
  try {
    const soon = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
    const accounts = await db.instagramAccount.findMany({ where: { status: 'ACTIVE', tokenExpiresAt: { lte: soon } } })
    for (const a of accounts) {
      const r = await refreshToken(a.accessToken)
      if (r.ok) {
        await db.instagramAccount.update({ where: { id: a.id }, data: { accessToken: r.token, tokenExpiresAt: new Date(Date.now() + r.expiresIn * 1000) } })
        refreshed++
      } else {
        failed++
        if (a.tokenExpiresAt < new Date()) await db.instagramAccount.update({ where: { id: a.id }, data: { status: 'ERROR' } })
        console.error('instagram token refresh failed for', a.id, r.error)
      }
    }
  } catch (e) {
    console.error('instagram refreshExpiringTokens failed:', e)
  }
  return { refreshed, failed }
}

// Подписанный запрос Meta (signed_request) — приходит при деавторизации приложения и при запросе на удаление данных:
// «подпись.данные», оба в base64url, подпись — HMAC-SHA256 данных секретом приложения. Возвращает данные (в них user_id)
// или null, если подпись не сошлась.
export function parseSignedRequest(signed: string): { user_id?: string } | null {
  const [sig, payload] = signed.split('.')
  if (!sig || !payload) return null
  const secrets = [process.env.INSTAGRAM_APP_SECRET, process.env.META_APP_SECRET].filter((x): x is string => !!x)
  const valid = secrets.some((secret) => {
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url')
    return expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
  })
  if (!valid) return null
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}
