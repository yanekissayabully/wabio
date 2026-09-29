import { headers } from 'next/headers'
import { db } from '@/lib/db'

// Простой rate limit на своей базе (см. RateLimitHit в схеме) — без
// Redis/Upstash, чтобы не заводить ещё один внешний сервис ради этого.
// Не атомарно под очень высокой конкурентной нагрузкой (сначала считаем,
// потом пишем — не одна транзакция), это сдерживающий барьер против
// перебора/спама формы, а не криптографическая гарантия точного лимита.
export async function checkRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const since = new Date(Date.now() - windowMs)
  const count = await db.rateLimitHit.count({ where: { key, createdAt: { gte: since } } })
  if (count >= limit) return false
  await db.rateLimitHit.create({ data: { key } })

  // Оппортунистическая чистка старых строк — вместо отдельной cron-задачи.
  // 2% вызовов — не в каждый запрос, чтобы не тратить лишний round-trip.
  if (Math.random() < 0.02) {
    const staleBefore = new Date(Date.now() - 24 * 60 * 60 * 1000)
    db.rateLimitHit.deleteMany({ where: { createdAt: { lt: staleBefore } } }).catch(() => {})
  }

  return true
}

// IP звонящего — из заголовков Vercel/прокси. За NAT несколько разных людей
// могут делить один IP (общий офис, мобильный оператор) — жёсткий, но
// единственный практичный способ идентифицировать анонимного вызывающего
// без куки/сессии (её как раз у него ещё и нет, это же вход/регистрация).
export async function getClientIp(): Promise<string> {
  const h = await headers()
  const forwarded = h.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return h.get('x-real-ip') || 'unknown'
}
