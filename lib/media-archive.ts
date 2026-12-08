import { put } from '@vercel/blob'
import { db } from '@/lib/db'
import { openMessageMedia } from '@/lib/media-source'
import { getState, setState } from '@/lib/system-state'

// Своя копия вложений. Meta хранит файлы WhatsApp около 30 дней, ссылки Instagram CDN живут ещё меньше — после этого
// клиент открывает чат и видит «файл недоступен». Фоновая задача (cron /api/cron/frequent, раз в 10 минут) скачивает
// вложения у источника и кладёт в наш Vercel Blob (приватно, папка media/ наружу не отдаётся — только через
// /api/media/[messageId] с проверкой компании). openMessageMedia после этого отдаёт нашу копию.
//
// Два прохода: свежие сообщения (последние 3 дня, до 3 попыток на файл) и разовая докачка старых — от 3 до 30 дней
// назад, пока Meta их ещё отдаёт; докуда дошли, храним в SystemState.

const FRESH_MS = 3 * 864e5
const MAX_AGE_MS = 30 * 864e5
const MAX_TRIES = 3
const MAX_BYTES = 60 * 1024 * 1024 // больше — не копируем (WhatsApp пускает документы до 100 МБ, такие редки)
const CONCURRENCY = 4
const BACKFILL_DONE = 'mediaArchive.backfillDone'
const BACKFILL_CURSOR = 'mediaArchive.backfillCursor'

const HAS_MEDIA = { OR: [{ mediaId: { not: null } }, { mediaUrl: { not: null } }] }

type Pending = Awaited<ReturnType<typeof findPending>>[number]
type Result = 'stored' | 'source_failed' | 'too_large' | 'put_failed'

function findPending(where: { gt?: Date; lt?: Date }, take: number) {
  return db.message.findMany({
    where: { createdAt: where, mediaStoredPath: null, mediaArchiveTries: { lt: MAX_TRIES }, ...HAS_MEDIA },
    orderBy: { createdAt: 'desc' },
    take,
  })
}

// Путь в хранилище для файла, который уже наш (исходящие Instagram кладём в outgoing/ и отдаём через /api/files/…).
function ownPathname(mediaUrl: string | null) {
  if (!mediaUrl) return null
  const marker = mediaUrl.indexOf('/api/files/')
  if (marker < 0) return null
  const site = process.env.SITE_URL || 'https://wabio.kz'
  if (!mediaUrl.startsWith(site) && !mediaUrl.startsWith('https://wabio.kz')) return null
  return decodeURIComponent(mediaUrl.slice(marker + '/api/files/'.length))
}

export async function archiveMessageMedia(message: Pending): Promise<Result> {
  const own = ownPathname(message.mediaUrl)
  if (own) {
    await db.message.update({ where: { id: message.id }, data: { mediaStoredPath: own } })
    return 'stored'
  }

  const media = await openMessageMedia(message, { stored: false }).catch(() => null)
  const fail = async (r: Result) => {
    await db.message.update({ where: { id: message.id }, data: { mediaArchiveTries: r === 'too_large' ? MAX_TRIES : { increment: 1 } } })
    return r
  }
  if (!media || !media.ok) return fail('source_failed')
  const declared = Number(media.res.headers.get('content-length') || 0)
  if (declared > MAX_BYTES) {
    await media.res.body?.cancel().catch(() => {})
    return fail('too_large')
  }
  let bytes: Buffer
  try {
    bytes = Buffer.from(await media.res.arrayBuffer())
  } catch {
    return fail('source_failed')
  }
  if (bytes.length > MAX_BYTES) return fail('too_large')

  try {
    const uploaded = await put(`media/${message.companyId}/${message.id}`, bytes, {
      access: 'private',
      contentType: media.mime,
      allowOverwrite: true,
      multipart: bytes.length > 8 * 1024 * 1024,
    })
    await db.message.update({ where: { id: message.id }, data: { mediaStoredPath: uploaded.pathname } })
    return 'stored'
  } catch (e) {
    // Не засчитываем попытку: сбой хранилища — не вина файла, на следующем запуске попробуем снова.
    console.error('media archive: put failed', message.id, e)
    return 'put_failed'
  }
}

async function runPool(items: Pending[], deadline: number) {
  const results: { item: Pending; result: Result }[] = []
  let next = 0
  let storageDown = false
  async function worker() {
    while (next < items.length && Date.now() < deadline && !storageDown) {
      const item = items[next++]
      const result = await archiveMessageMedia(item).catch((e) => {
        console.error('media archive: failed', item.id, e)
        return 'source_failed' as Result
      })
      if (result === 'put_failed') storageDown = true
      results.push({ item, result })
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return { results, storageDown }
}

function tally(results: { result: Result }[]) {
  const t: Record<string, number> = {}
  for (const r of results) t[r.result] = (t[r.result] ?? 0) + 1
  return t
}

export async function archivePendingMedia({ budgetMs = 45_000, batch = 40 } = {}) {
  const now = Date.now()
  const deadline = now + budgetMs

  const fresh = await runPool(await findPending({ gt: new Date(now - FRESH_MS) }, batch), deadline)
  const out: Record<string, unknown> = { fresh: tally(fresh.results) }
  if (fresh.storageDown || Date.now() > deadline - 5_000 || (await getState(BACKFILL_DONE))) return out

  // Докачка старых: идём от свежих к старым, курсор — дата самого старого обработанного сообщения.
  const cursorRaw = await getState(BACKFILL_CURSOR)
  const cursor = cursorRaw ? new Date(cursorRaw) : new Date(now - FRESH_MS)
  const old = await findPending({ lt: cursor, gt: new Date(now - MAX_AGE_MS) }, batch)
  const backfill = await runPool(old, deadline)
  out.backfill = tally(backfill.results)
  if (backfill.storageDown) return out
  const attempted = backfill.results.map((r) => r.item.createdAt.getTime())
  if (old.length < batch && attempted.length === old.length) {
    await setState(BACKFILL_DONE, new Date().toISOString())
    out.backfillDone = true
  } else if (attempted.length) {
    await setState(BACKFILL_CURSOR, new Date(Math.min(...attempted)).toISOString())
  }
  return out
}
