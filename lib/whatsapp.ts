const GRAPH_VERSION = 'v21.0'

type Account = { phoneNumberId: string; accessToken: string | null }
export type MediaKind = 'image' | 'video' | 'audio' | 'document'

type OutMessage =
  | { type: 'text'; text: string }
  | { type: 'template'; name: string; language: string; variables?: string[] } // variables — значения {{1}}, {{2}}… по порядку, в тело шаблона
  | { type: MediaKind; mediaId: string; caption?: string; filename?: string }

// Общая точка отправки сообщений через Cloud API — используется и обычной
// отправкой из чата, и рассылкой по шаблону, и пересылкой/отправкой медиа.
export async function sendWhatsAppMessage(account: Account, to: string, message: OutMessage) {
  if (!account.accessToken) return { ok: false as const, error: { message: 'no_access_token' } }

  let payload: Record<string, unknown>
  if (message.type === 'text') {
    payload = { messaging_product: 'whatsapp', to, type: 'text', text: { body: message.text } }
  } else if (message.type === 'template') {
    const template: Record<string, unknown> = { name: message.name, language: { code: message.language } }
    if (message.variables && message.variables.length > 0) {
      template.components = [{ type: 'BODY', parameters: message.variables.map((text) => ({ type: 'text', text })) }]
    }
    payload = { messaging_product: 'whatsapp', to, type: 'template', template }
  } else {
    const media: Record<string, unknown> = { id: message.mediaId }
    if (message.caption) media.caption = message.caption
    if (message.type === 'document' && message.filename) media.filename = message.filename
    payload = { messaging_product: 'whatsapp', to, type: message.type, [message.type]: media }
  }

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${account.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${account.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const json = await res.json()
  if (!res.ok) return { ok: false as const, error: json.error ?? json }
  return { ok: true as const, waMessageId: json.messages?.[0]?.id as string | undefined }
}

// Загружает файл в медиатеку WABA — нужно перед отправкой нового вложения
// (не путать с пересылкой, где media_id уже существует и переиспользуется).
export async function uploadWhatsAppMedia(account: Account, file: Blob, filename: string) {
  if (!account.accessToken) return { ok: false as const, error: { message: 'no_access_token' } }

  const form = new FormData()
  form.append('messaging_product', 'whatsapp')
  form.append('file', file, filename)

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${account.phoneNumberId}/media`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${account.accessToken}` },
    body: form,
  })
  const json = await res.json()
  if (!res.ok || !json.id) return { ok: false as const, error: json.error ?? json }
  return { ok: true as const, mediaId: json.id as string }
}

export function mediaKindFromMime(mime: string): MediaKind {
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  return 'document'
}
