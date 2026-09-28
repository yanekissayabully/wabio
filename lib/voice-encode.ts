import { FFmpeg } from '@ffmpeg/ffmpeg'
import { toBlobURL, fetchFile } from '@ffmpeg/util'

// Записанный в браузере звук приходит в том формате, который дал MediaRecorder
// (в Chrome/Edge — webm/opus, в Firefox — ogg/opus, в Safari — mp4/aac, часто
// фрагментированный). WhatsApp Cloud API официально поддерживает только
// aac/amr/mp3/mp4/ogg(opus), но на практике даже эти форматы иногда приходят
// от Safari в виде, который Meta не может распознать ("uploaded with mimetype
// audio/mp4, however on processing it is of type application/octet-stream") —
// сама браузерная запись валидна, просто нестандартно упакована.
//
// Раньше здесь был Web Audio API (decodeAudioData) + lamejs — но decodeAudioData
// в части браузеров либо не справляется с такой записью, либо результат всё
// равно не проходит на стороне Meta при обычной пересылке как есть. ffmpeg.wasm
// сам разбирает контейнер (гораздо терпимее нативного decodeAudioData) и
// перекодирует в honest, полностью валидный MP3 — грузится по требованию из
// CDN (~30 МБ, только при первой записи голосового в сессии), работает целиком
// в браузере, сервера не касается.
const CORE_VERSION = '0.12.9'
const CORE_BASE_URL = `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/umd`

let ffmpegPromise: Promise<FFmpeg> | null = null

async function getFFmpeg(): Promise<FFmpeg> {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const ffmpeg = new FFmpeg()
      await ffmpeg.load({
        coreURL: await toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.wasm`, 'application/wasm'),
      })
      return ffmpeg
    })()
    // Если загрузка ffmpeg сорвалась (например, сеть моргнула) — не залипаем
    // навсегда в отклонённом промисе, следующая попытка записи попробует заново.
    ffmpegPromise.catch(() => { ffmpegPromise = null })
  }
  return ffmpegPromise
}

export async function blobToMp3(blob: Blob): Promise<Blob> {
  const ffmpeg = await getFFmpeg()
  const inputName = `input.${extFromMime(blob.type)}`
  const outputName = 'output.mp3'

  await ffmpeg.writeFile(inputName, await fetchFile(blob))
  try {
    await ffmpeg.exec(['-i', inputName, '-vn', '-ar', '44100', '-ac', '1', '-b:a', '64k', outputName])
    const data = await ffmpeg.readFile(outputName)
    return new Blob([data as Uint8Array], { type: 'audio/mpeg' })
  } finally {
    await ffmpeg.deleteFile(inputName).catch(() => {})
    await ffmpeg.deleteFile(outputName).catch(() => {})
  }
}

// По типу записанного blob'а — примерное расширение файла, чтобы ffmpeg
// увереннее определил контейнер (сам он всё равно смотрит на содержимое, но
// с подходящим расширением меньше шансов на ошибку демультиплексора).
export function extFromMime(mime: string): string {
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3'
  if (mime.includes('webm')) return 'webm'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mp4') || mime.includes('aac') || mime.includes('m4a')) return 'mp4'
  return 'dat'
}
