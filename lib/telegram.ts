import crypto from 'crypto'

// Telegram через официальный Bot API: компания создаёт бота в @BotFather и даёт нам его токен,
// мы ставим вебхук (setWebhook) на /api/webhook/telegram/<id> с секретом, который Telegram
// присылает в заголовке каждого запроса. Клиенты пишут боту — сообщения приходят в общий
// инбокс. Отвечать можно в любое время (окон на 24 часа, как у WhatsApp/Instagram, нет), но
// только тем, кто сам начал диалог с ботом (нажал Start) — первым бот писать не может.
const API = 'https://api.telegram.org'

// Telegram-контакт хранится с waId "tg_<chat_id>" — префикс гарантирует, что такой id никогда
// не примут за телефон (рассылки и боты работают только по WhatsApp-контактам).
export const TG_PREFIX = 'tg_'
export const tgWaId = (chatId: string | number) => `${TG_PREFIX}${chatId}`
export const isTelegramWaId = (waId: string) => waId.startsWith(TG_PREFIX)
export const chatIdFromWaId = (waId: string) => waId.slice(TG_PREFIX.length)

// message_id в Telegram уникален только внутри чата, а у нас waMessageId уникален на всю базу.
export const tgMessageKey = (botId: string, chatId: string | number, messageId: string | number) => `tg:${botId}:${chatId}:${messageId}`

export const TG_MAX_TEXT = 4096

type Result<T> = ({ ok: true } & T) | { ok: false; error: string }

async function call(token: string, method: string, body?: Record<string, unknown>): Promise<Result<{ result: any }>> {
  try {
    const res = await fetch(`${API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(15000),
    })
    const j = await res.json().catch(() => null)
    if (!j?.ok) return { ok: false, error: j?.description || `HTTP ${res.status}` }
    return { ok: true, result: j.result }
  } catch (e) {
    return { ok: false, error: `Нет ответа от Telegram: ${String(e)}` }
  }
}

// Проверка токена и данные бота.
export async function getMe(token: string): Promise<Result<{ botId: string; username: string | null }>> {
  const r = await call(token, 'getMe')
  if (!r.ok) return r
  return { ok: true, botId: String(r.result.id), username: r.result.username ? String(r.result.username) : null }
}

export async function setWebhook(token: string, url: string, secret: string): Promise<Result<{}>> {
  const r = await call(token, 'setWebhook', { url, secret_token: secret, allowed_updates: ['message'] })
  return r.ok ? { ok: true } : r
}

export async function deleteWebhook(token: string): Promise<Result<{}>> {
  const r = await call(token, 'deleteWebhook')
  return r.ok ? { ok: true } : r
}

export async function sendMessage(token: string, chatId: string, text: string): Promise<Result<{ messageId: string }>> {
  const r = await call(token, 'sendMessage', { chat_id: chatId, text })
  if (!r.ok) return r
  return { ok: true, messageId: String(r.result.message_id) }
}

// Путь файла на серверах Telegram по file_id — дальше файл скачивается с fileUrl().
export async function getFilePath(token: string, fileId: string): Promise<Result<{ path: string }>> {
  const r = await call(token, 'getFile', { file_id: fileId })
  if (!r.ok) return r
  if (!r.result?.file_path) return { ok: false, error: 'no_file_path' }
  return { ok: true, path: String(r.result.file_path) }
}
export const fileUrl = (token: string, path: string) => `${API}/file/bot${token}/${path}`

export function newWebhookSecret(): string {
  return crypto.randomBytes(24).toString('hex')
}

// Сравнение секрета из заголовка X-Telegram-Bot-Api-Secret-Token с сохранённым.
export function verifySecret(header: string | null, secret: string): boolean {
  if (!header || header.length !== secret.length) return false
  return crypto.timingSafeEqual(Buffer.from(header), Buffer.from(secret))
}

export type TgInbound = {
  chatId: string
  messageId: number
  timestampMs: number
  name: string | null // имя и фамилия в Telegram
  username: string | null
  text: string | null // текст или подпись к файлу
  type: string // text | image | video | audio | document
  fileId: string | null
  mime: string | null
  filename: string | null
  isVoice: boolean
}

// Из update достаём обычное сообщение из личного чата с ботом. Группы, каналы и сообщения
// от ботов пропускаем — нужны только клиенты, которые пишут боту напрямую.
export function parseUpdate(update: any): TgInbound | null {
  const m = update?.message
  if (!m || m.chat?.type !== 'private' || m.from?.is_bot) return null
  const base = {
    chatId: String(m.chat.id),
    messageId: Number(m.message_id),
    timestampMs: (Number(m.date) || Math.floor(Date.now() / 1000)) * 1000,
    name: [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || null,
    username: m.from?.username ? String(m.from.username) : null,
    text: typeof m.text === 'string' ? m.text : typeof m.caption === 'string' ? m.caption : null,
    fileId: null as string | null,
    mime: null as string | null,
    filename: null as string | null,
    isVoice: false,
  }
  if (Array.isArray(m.photo) && m.photo.length > 0) {
    // Telegram присылает несколько размеров — последний самый большой.
    return { ...base, type: 'image', fileId: m.photo[m.photo.length - 1].file_id, mime: 'image/jpeg' }
  }
  if (m.document?.file_id) return { ...base, type: 'document', fileId: m.document.file_id, mime: m.document.mime_type ?? null, filename: m.document.file_name ?? null }
  if (m.voice?.file_id) return { ...base, type: 'audio', fileId: m.voice.file_id, mime: m.voice.mime_type ?? 'audio/ogg', isVoice: true }
  if (m.audio?.file_id) return { ...base, type: 'audio', fileId: m.audio.file_id, mime: m.audio.mime_type ?? null, filename: m.audio.file_name ?? null }
  if (m.video?.file_id) return { ...base, type: 'video', fileId: m.video.file_id, mime: m.video.mime_type ?? 'video/mp4' }
  if (m.video_note?.file_id) return { ...base, type: 'video', fileId: m.video_note.file_id, mime: 'video/mp4' }
  // Обычный (не анимированный) стикер показываем как картинку; остальное — подписью.
  if (m.sticker?.file_id && !m.sticker.is_animated && !m.sticker.is_video) return { ...base, type: 'image', fileId: m.sticker.file_id, mime: 'image/webp' }
  if (base.text !== null) return { ...base, type: 'text' }
  return { ...base, type: 'text', text: '[сообщение этого типа не поддерживается]' }
}
