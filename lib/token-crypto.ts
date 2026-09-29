import crypto from 'crypto'

// Шифрование access-токенов WhatsApp-аккаунтов перед сохранением в базу
// (AES-256-GCM, ключ — TOKEN_ENCRYPTION_KEY, 32 байта в base64). Пока не
// завели отдельный KMS — ключ лежит в переменных окружения Vercel, не в базе
// и не в коде. Если базу когда-нибудь утащат — без этого ключа токены бесполезны.
//
// Формат хранения: "v1:<iv base64>:<authTag base64>:<ciphertext base64>" —
// префикс версии на будущее, если алгоритм/ключ когда-нибудь придётся сменить.
const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12 // рекомендация NIST для GCM

function getKey(): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY
  if (!raw) throw new Error('TOKEN_ENCRYPTION_KEY не задан в окружении')
  const key = Buffer.from(raw, 'base64')
  if (key.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY должен быть 32 байта (base64)')
  return key
}

export function encryptToken(plaintext: string): string {
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`
}

// Токены, сохранённые до этой миграции, ещё не зашифрованы (не начинаются с
// "v1:") — возвращаем как есть, чтобы не сломать уже подключённые номера,
// пока их не переподключат или не прогонят через миграцию (см. scripts/).
export function decryptToken(stored: string): string {
  if (!stored.startsWith('v1:')) return stored
  const [, ivB64, authTagB64, dataB64] = stored.split(':')
  const iv = Buffer.from(ivB64, 'base64')
  const authTag = Buffer.from(authTagB64, 'base64')
  const data = Buffer.from(dataB64, 'base64')
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv)
  decipher.setAuthTag(authTag)
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()])
  return decrypted.toString('utf8')
}
