import { NextRequest } from 'next/server'
import sharp from 'sharp'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { sendWhatsAppMessage, uploadWhatsAppMedia, mediaKindFromMime } from '@/lib/whatsapp'
import { markWaitingClient } from '@/lib/chat-status'

export const runtime = 'nodejs'

// Лимиты Meta по типам вложений (см. документацию Cloud API) — проверяем
// сами, чтобы отдать понятную ошибку сразу, а не ждать отказа от Meta.
const MAX_BYTES: Record<string, number> = {
  image: 5 * 1024 * 1024,
  video: 16 * 1024 * 1024,
  audio: 16 * 1024 * 1024,
  document: 100 * 1024 * 1024,
}

// POST (multipart/form-data): whatsappAccountId, to, file, caption?, isVoiceNote? —
// загружает вложение в Meta и отправляет его текущему контакту.
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const form = await req.formData().catch(() => null)
  const whatsappAccountId = String(form?.get('whatsappAccountId') ?? '')
  const to = String(form?.get('to') ?? '')
  const caption = String(form?.get('caption') ?? '') || undefined
  const isVoiceNote = form?.get('isVoiceNote') === '1'
  const file = form?.get('file')

  if (!whatsappAccountId || !to || !(file instanceof Blob)) {
    return Response.json({ error: 'missing_fields', message: 'Нужны whatsappAccountId, to, file' }, { status: 400 })
  }

  const account = await db.whatsAppAccount.findUnique({ where: { id: whatsappAccountId } })
  if (!account || account.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const filename = (file as File).name || 'file'
  const mimeType = file.type || 'application/octet-stream'
  const kind = mediaKindFromMime(mimeType)

  // Meta принимает картинки только JPEG или PNG/RGBA ≤8 бит на канал — а
  // скриншоты и экспорты из Canva/Figma нередко оказываются 16-битным PNG
  // или с нестандартным цветовым профилем, и Meta их тихо отклоняет с ошибкой
  // "Image is invalid" (разобрали на живом случае 20.10.2026). Перекодируем
  // КАЖДОЕ фото в обычный 8-битный JPEG перед отправкой — так у Meta не
  // остаётся повода отклонить файл из-за формата. Прозрачность (если была)
  // заменяется белой подложкой — приемлемо для чата, не для логотипов с
  // дизайном под прозрачный фон, но для них это не основной сценарий.
  let uploadBlob: Blob = file
  let uploadFilename = filename
  let uploadMime = mimeType
  if (kind === 'image') {
    try {
      const original = Buffer.from(await file.arrayBuffer())
      const normalized = await sharp(original).rotate().flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()
      uploadBlob = new Blob([normalized], { type: 'image/jpeg' })
      uploadFilename = filename.replace(/\.[^.]+$/, '') + '.jpg'
      uploadMime = 'image/jpeg'
    } catch {
      // Файл не похож на картинку, которую sharp умеет читать — пусть
      // Meta сама скажет точнее, что с ним не так, отправляем как есть.
    }
  }

  if (uploadBlob.size > MAX_BYTES[kind]) {
    const mb = Math.round(MAX_BYTES[kind] / 1024 / 1024)
    return Response.json({ error: 'file_too_large', message: `Файл больше ${mb} МБ — WhatsApp не примет такое вложение этого типа` }, { status: 400 })
  }

  const uploaded = await uploadWhatsAppMedia(account, uploadBlob, uploadFilename)
  if (!uploaded.ok) {
    return Response.json({ error: 'upload_failed', details: uploaded.error }, { status: 400 })
  }

  const waId = to.replace(/[^0-9]/g, '')
  const sent = await sendWhatsAppMessage(account, waId, { type: kind, mediaId: uploaded.mediaId, caption, filename: kind === 'document' ? filename : undefined })
  if (!sent.ok) {
    return Response.json({ error: 'send_failed', details: sent.error }, { status: 400 })
  }

  const contact = await db.contact.upsert({
    where: { companyId_waId: { companyId: account.companyId, waId } },
    update: { lastMessageAt: new Date() },
    create: { companyId: account.companyId, waId, lastMessageAt: new Date() },
  })

  const message = await db.message.create({
    data: {
      companyId: account.companyId,
      whatsappAccountId: account.id,
      contactId: contact.id,
      direction: 'OUTBOUND',
      waMessageId: sent.waMessageId,
      type: kind,
      body: caption ?? null,
      status: 'sent',
      mediaId: uploaded.mediaId,
      mediaMimeType: uploadMime,
      mediaFilename: kind === 'document' ? filename : null,
      isVoiceNote: isVoiceNote && kind === 'audio',
      senderId: dbUser.id,
    },
  })
  await markWaitingClient(contact.id)

  return Response.json({ ok: true, messageId: message.id })
}
