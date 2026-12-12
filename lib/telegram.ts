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
export async function getMe(token: string): Promise<Result<{ botId: string; username: string | null; canConnectToBusiness: boolean }>> {
  const r = await call(token, 'getMe')
  if (!r.ok) return r
  return {
    ok: true,
    botId: String(r.result.id),
    username: r.result.username ? String(r.result.username) : null,
    // true, если в @BotFather включён Business Mode — только тогда бота можно подключить к основному аккаунту
    canConnectToBusiness: r.result.can_connect_to_business === true,
  }
}

export async function setWebhook(token: string, url: string, secret: string): Promise<Result<{}>> {
  // business_*: переписки основного аккаунта, подключённого к боту через Telegram Business
  const r = await call(token, 'setWebhook', { url, secret_token: secret, allowed_updates: ['message', 'business_connection', 'business_message'] })
  return r.ok ? { ok: true } : r
}

export async function deleteWebhook(token: string): Promise<Result<{}>> {
  const r = await call(token, 'deleteWebhook')
  return r.ok ? { ok: true } : r
}

// businessConnectionId — ответ от имени основного аккаунта (Telegram Business); Telegram разрешает такие
// ответы только в чатах, где клиент писал за последние 24 часа, иначе вернёт ошибку.
export async function sendMessage(token: string, chatId: string, text: string, businessConnectionId?: string | null): Promise<Result<{ messageId: string }>> {
  const r = await call(token, 'sendMessage', { chat_id: chatId, text, ...(businessConnectionId ? { business_connection_id: businessConnectionId } : {}) })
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
  replyToMessageId: number | null // клиент ответил на это сообщение (reply)
  type: string // text | image | video | audio | document
  fileId: string | null
  mime: string | null
  filename: string | null
  isVoice: boolean
  businessConnectionId: string | null // сообщение пришло через основной аккаунт (Telegram Business)
  outbound: boolean // true — написал сам владелец аккаунта (из приложения Telegram), а не клиент
}

// Из update достаём обычное сообщение из личного чата с ботом. Группы, каналы и сообщения
// от ботов пропускаем — нужны только клиенты, которые пишут боту напрямую.
export function parseUpdate(update: any): TgInbound | null {
  const biz = !!update?.business_message
  const m = update?.message ?? update?.business_message
  if (!m || m.chat?.type !== 'private') return null
  if (!biz && m.from?.is_bot) return null
  // Отправлено нашим же ботом от имени аккаунта — мы это сообщение уже записали при отправке.
  if (biz && m.sender_business_bot) return null
  const chatId = String(m.chat.id)
  // В бизнес-переписке в чате двое: владелец аккаунта и клиент. Если отправитель не равен собеседнику
  // (chat.id) — писал владелец. (Документация Telegram это прямо не описывает — проверено логикой личного чата.)
  const outbound = biz && m.from?.id !== undefined && String(m.from.id) !== chatId
  // Имя клиента берём из чата (там всегда собеседник); у обычного бота чат совпадает с отправителем.
  const person = (src: any) => ({ name: [src?.first_name, src?.last_name].filter(Boolean).join(' ') || null, username: src?.username ? String(src.username) : null })
  const who = person(m.chat).name || person(m.chat).username ? person(m.chat) : outbound ? { name: null, username: null } : person(m.from)
  const base = {
    chatId,
    messageId: Number(m.message_id),
    timestampMs: (Number(m.date) || Math.floor(Date.now() / 1000)) * 1000,
    name: who.name,
    username: who.username,
    businessConnectionId: biz && m.business_connection_id ? String(m.business_connection_id) : null,
    outbound,
    text: typeof m.text === 'string' ? m.text : typeof m.caption === 'string' ? m.caption : null,
    replyToMessageId: m.reply_to_message?.message_id != null ? Number(m.reply_to_message.message_id) : null,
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

export type TgConnection = { id: string; ownerId: string; ownerName: string | null; ownerUsername: string | null; canReply: boolean; isEnabled: boolean }

// Событие business_connection: владелец подключил (или отключил/изменил) бота в Telegram Business.
export function parseBusinessConnection(update: any): TgConnection | null {
  const c = update?.business_connection
  if (!c?.id) return null
  return {
    id: String(c.id),
    ownerId: String(c.user?.id ?? ''),
    ownerName: [c.user?.first_name, c.user?.last_name].filter(Boolean).join(' ') || null,
    ownerUsername: c.user?.username ? String(c.user.username) : null,
    // can_reply лежит в rights (в старых версиях API был полем самого подключения)
    canReply: c.rights?.can_reply === true || c.can_reply === true,
    isEnabled: c.is_enabled !== false,
  }
}

export type TgMediaKind = 'image' | 'video' | 'audio' | 'voice' | 'document'
const MEDIA_METHOD: Record<TgMediaKind, { method: string; field: string }> = {
  image: { method: 'sendPhoto', field: 'photo' },
  video: { method: 'sendVideo', field: 'video' },
  audio: { method: 'sendAudio', field: 'audio' },
  voice: { method: 'sendVoice', field: 'voice' },
  document: { method: 'sendDocument', field: 'document' },
}

// Отправка файла: Telegram принимает загрузку формой (multipart). file_id из ответа сохраняем, чтобы
// показывать это вложение в чате (через getFile), как и входящие.
export async function sendMedia(
  token: string,
  chatId: string,
  kind: TgMediaKind,
  file: Blob,
  filename: string,
  opts: { caption?: string; businessConnectionId?: string | null } = {},
): Promise<Result<{ messageId: string; fileId: string | null }>> {
  const { method, field } = MEDIA_METHOD[kind]
  const form = new FormData()
  form.append('chat_id', chatId)
  form.append(field, file, filename)
  if (opts.caption) form.append('caption', opts.caption.slice(0, 1024))
  if (opts.businessConnectionId) form.append('business_connection_id', opts.businessConnectionId)
  try {
    const res = await fetch(`${API}/bot${token}/${method}`, { method: 'POST', body: form, signal: AbortSignal.timeout(60000) })
    const j = await res.json().catch(() => null)
    if (!j?.ok) return { ok: false, error: j?.description || `HTTP ${res.status}` }
    const r = j.result
    const fileId = (Array.isArray(r.photo) ? r.photo[r.photo.length - 1]?.file_id : null) ?? r.video?.file_id ?? r.voice?.file_id ?? r.audio?.file_id ?? r.document?.file_id ?? null
    return { ok: true, messageId: String(r.message_id), fileId }
  } catch (e) {
    return { ok: false, error: `Нет ответа от Telegram: ${String(e)}` }
  }
}
