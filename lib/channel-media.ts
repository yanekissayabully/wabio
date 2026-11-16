import sharp from 'sharp'
import { db } from '@/lib/db'
import { mediaKindFromMime } from '@/lib/whatsapp'
import { markWaitingClient } from '@/lib/chat-status'
import { chatIdFromWaId, sendMedia, tgMessageKey, type TgMediaKind } from '@/lib/telegram'
import { IG_MEDIA_RULES, IG_WINDOW_MS, igsidFromWaId, sendInstagramMedia, type IgMediaKind } from '@/lib/instagram'

// Отправка файлов клиентам в Telegram и Instagram. Логика вынесена из маршрутов /api/telegram/send-media и
// /api/instagram/send-media, чтобы её можно было проверять отдельно; маршруты только проверяют вход.
export type Actor = { id: string; companyId: string }
export type Outcome = { status: number; body: Record<string, unknown> }
const fail = (status: number, error: string, message?: string): Outcome => ({ status, body: { error, ...(message ? { message } : {}) } })

// --- Telegram ---------------------------------------------------------------------------------------------
// Лимиты Telegram Bot API при загрузке файла: фото до 10 МБ, остальное до 50 МБ (на деле ещё и тело запроса к
// нашему серверу, около 4,5 МБ — клиент заранее сжимает фото).
const TG_MAX = { image: 10 * 1024 * 1024, other: 50 * 1024 * 1024 }

export async function sendTelegramMediaFromForm(user: Actor, form: FormData): Promise<Outcome> {
  const contactId = String(form.get('contactId') ?? '')
  const caption = String(form.get('caption') ?? '').trim() || undefined
  const isVoiceNote = form.get('isVoiceNote') === '1'
  const file = form.get('file')
  if (!contactId || !(file instanceof Blob)) return fail(400, 'missing_fields', 'Нужны contactId и file')

  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== user.companyId) return fail(403, 'forbidden')
  if (contact.channel !== 'TELEGRAM') return fail(400, 'wrong_channel')

  const last = await db.message.findFirst({ where: { contactId, telegramAccountId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { telegramAccountId: true, telegramConnectionId: true } })
  const account = last?.telegramAccountId ? await db.telegramAccount.findUnique({ where: { id: last.telegramAccountId } }) : null
  if (!account || account.companyId !== user.companyId || account.status !== 'ACTIVE') {
    return fail(409, 'account_not_active', 'Telegram-бот отключён — подключите его заново в Настройках')
  }

  let blob: Blob = file
  let filename = (file as File).name || 'file'
  let mime = file.type || 'application/octet-stream'
  const baseKind = mediaKindFromMime(mime)
  let kind: TgMediaKind = baseKind === 'audio' && isVoiceNote ? 'voice' : baseKind

  // Фото перекодируем в обычный JPEG (поворот по EXIF, разумный размер) — иначе Telegram может отклонить слишком
  // большие размеры или экзотические форматы. Не получилось — отправим документом без потери качества.
  if (kind === 'image') {
    try {
      const out = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer()
      blob = new Blob([new Uint8Array(out)], { type: 'image/jpeg' })
      filename = filename.replace(/\.[^.]+$/, '') + '.jpg'
      mime = 'image/jpeg'
    } catch {
      kind = 'document'
    }
  }

  const max = kind === 'image' ? TG_MAX.image : TG_MAX.other
  if (blob.size > max) return fail(400, 'file_too_large', `Файл больше ${Math.round(max / 1024 / 1024)} МБ — Telegram не примет такое вложение`)

  const chatId = chatIdFromWaId(contact.waId)
  const connectionId = last?.telegramConnectionId ?? null
  const sent = await sendMedia(account.accessToken, chatId, kind, blob, filename, { caption, businessConnectionId: connectionId })
  if (!sent.ok) {
    console.error('Telegram sendMedia failed:', sent.error)
    return fail(400, 'send_failed', sent.error)
  }

  const uiType = kind === 'voice' ? 'audio' : kind
  const message = await db.message.create({
    data: {
      companyId: account.companyId,
      telegramAccountId: account.id,
      telegramConnectionId: connectionId,
      contactId,
      direction: 'OUTBOUND',
      waMessageId: tgMessageKey(account.botId, chatId, sent.messageId),
      type: uiType,
      body: caption ?? null,
      status: 'sent',
      mediaId: sent.fileId,
      mediaMimeType: mime,
      mediaFilename: uiType === 'document' ? filename : null,
      isVoiceNote: kind === 'voice',
      senderId: user.id,
    },
  })
  await db.contact.update({ where: { id: contactId }, data: { lastMessageAt: new Date() } })
  await markWaitingClient(contactId)
  return { status: 200, body: { ok: true, messageId: message.id } }
}

// --- Instagram --------------------------------------------------------------------------------------------
function igKindFromMime(mime: string): IgMediaKind | null {
  for (const kind of Object.keys(IG_MEDIA_RULES) as IgMediaKind[]) if ((IG_MEDIA_RULES[kind].mimes as readonly string[]).includes(mime)) return kind
  return null
}

export type Storage = {
  put: (path: string, body: Blob, opts: { contentType: string }) => Promise<{ url: string }>
  del: (url: string) => Promise<unknown>
}

// Instagram берёт файл по публичной ссылке (загрузки байтами в этом API нет), поэтому файл перед отправкой кладётся
// в хранилище (Vercel Blob, ссылка с неугадываемым суффиксом), затем отправляется ссылка. Окно ответа — 24 часа.
export async function sendInstagramMediaFromForm(user: Actor, form: FormData, storage: Storage): Promise<Outcome> {
  const contactId = String(form.get('contactId') ?? '')
  const file = form.get('file')
  if (!contactId || !(file instanceof Blob)) return fail(400, 'missing_fields', 'Нужны contactId и file')

  const contact = await db.contact.findUnique({ where: { id: contactId } })
  if (!contact || contact.companyId !== user.companyId) return fail(403, 'forbidden')
  if (contact.channel !== 'INSTAGRAM') return fail(400, 'wrong_channel')

  const lastInbound = await db.message.findFirst({ where: { contactId, direction: 'INBOUND' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true, instagramAccountId: true } })
  if (!lastInbound || Date.now() - lastInbound.createdAt.getTime() > IG_WINDOW_MS) {
    return fail(409, 'window_closed', 'Прошло больше 24 часов с последнего сообщения клиента — Instagram не позволяет писать первым')
  }
  const account = lastInbound.instagramAccountId ? await db.instagramAccount.findUnique({ where: { id: lastInbound.instagramAccountId } }) : null
  if (!account || account.companyId !== user.companyId || account.status !== 'ACTIVE') {
    return fail(409, 'account_not_active', 'Instagram-аккаунт отключён или требует переподключения')
  }

  let blob: Blob = file
  let filename = (file as File).name || 'file'
  let mime = file.type || 'application/octet-stream'

  // Любое фото приводим к обычному JPEG (поворот по EXIF, до 8 МБ) — так проходят и HEIC с телефона, и тяжёлые PNG.
  if (mime.startsWith('image/')) {
    try {
      const out = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer()
      blob = new Blob([new Uint8Array(out)], { type: 'image/jpeg' })
      filename = filename.replace(/\.[^.]+$/, '') + '.jpg'
      mime = 'image/jpeg'
    } catch {
      return fail(400, 'unsupported_file', 'Не удалось прочитать это изображение')
    }
  }

  const kind = igKindFromMime(mime)
  if (!kind) return fail(400, 'unsupported_file', 'Instagram принимает только фото (JPEG/PNG), видео (mp4, mov, webm), аудио (aac, m4a, wav) и PDF')
  const rule = IG_MEDIA_RULES[kind]
  if (blob.size > rule.maxBytes) return fail(400, 'file_too_large', `Файл больше ${Math.round(rule.maxBytes / 1024 / 1024)} МБ — Instagram не примет такое вложение`)

  let url: string
  try {
    url = (await storage.put(`outgoing/${user.companyId}/${filename}`, blob, { contentType: mime })).url
  } catch (e) {
    console.error('Instagram media upload to storage failed:', e)
    return fail(500, 'storage_failed', 'Не удалось подготовить файл к отправке')
  }

  const sent = await sendInstagramMedia(account, igsidFromWaId(contact.waId), kind, url)
  if (!sent.ok) {
    console.error('Instagram sendMedia failed:', sent.error)
    await storage.del(url).catch(() => null) // не оставляем в хранилище файл, который не ушёл
    return fail(400, 'send_failed', sent.error)
  }

  const uiType = kind === 'file' ? 'document' : kind
  const message = await db.message.create({
    data: {
      companyId: account.companyId,
      instagramAccountId: account.id,
      contactId,
      direction: 'OUTBOUND',
      waMessageId: sent.mid,
      type: uiType,
      status: 'sent',
      mediaUrl: url,
      mediaMimeType: mime,
      mediaFilename: uiType === 'document' ? filename : null,
      senderId: user.id,
    },
  })
  await db.contact.update({ where: { id: contactId }, data: { lastMessageAt: new Date() } })
  await markWaitingClient(contactId)
  return { status: 200, body: { ok: true, messageId: message.id } }
}
