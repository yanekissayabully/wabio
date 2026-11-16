// Сжатие фото в браузере перед отправкой в чат. Телефонные фото обычно 3–8 МБ, а тело запроса к серверу
// ограничено (около 4,5 МБ) — без сжатия такие фото просто не уходили. Уменьшаем до 2560 px по длинной
// стороне и перекодируем в JPEG; если что-то не получилось, отдаём исходный файл как есть.
const MAX_SIDE = 2560
const SKIP_BELOW = 1_500_000 // небольшие файлы не трогаем

export async function compressImage(file: File): Promise<File> {
  try {
    if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < SKIP_BELOW) return file
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.fillStyle = '#ffffff' // прозрачность заменяем белым, как и на сервере
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}

// Максимальный размер файла, который пролезает в запрос к серверу.
export const MAX_UPLOAD_BYTES = 4_200_000
