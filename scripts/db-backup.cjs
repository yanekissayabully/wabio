// Offline checks for .github/workflows/db-backup.yml. No DB or bucket credentials required.
const fs = require('node:fs')
const { Transform, Writable } = require('node:stream')
const { pipeline } = require('node:stream/promises')

const hour = 3600_000
const retention = 14 * 24 * hour
const maxAge = 8 * hour
const minSize = 100_000

// pg_dump --format=plain separates COPY rows with LF (newlines inside values are escaped).
// Inspect a bounded prefix of each row, while forwarding the *original* bytes to gzip.
function checkDump() {
  const required = new Set(['Company', 'Contact', 'Message'])
  let header = false
  let complete = false
  let copying = false
  let table
  let prefix = ''
  function line(s) {
    if (copying) {
      if (s === '\\.') copying = false
      else if (s.length) required.delete(table)
    } else if (s === '-- PostgreSQL database dump') {
      header = true
    } else if (s.startsWith('COPY ')) {
      copying = true
      table = /^COPY public\."(Company|Contact|Message)" \(/.exec(s)?.[1]
    } else if (s === '-- PostgreSQL database dump complete') {
      complete = true
    }
  }
  return new Transform({
    transform(chunk, _, done) {
      for (let i = 0; i < chunk.length;) {
        const nl = chunk.indexOf(10, i)
        const end = nl === -1 ? chunk.length : nl
        if (prefix.length < 64) prefix += chunk.toString('latin1', i, Math.min(i + 64 - prefix.length, end))
        if (nl === -1) break
        line(prefix.replace(/\r$/, ''))
        prefix = ''
        i = nl + 1
      }
      done(null, chunk)
    },
    flush(done) {
      if (!header || !complete || required.size || copying || prefix) {
        return done(new Error('Incomplete PostgreSQL dump or missing Wabio data'))
      }
      done()
    },
  })
}

function snapshotTime(key) {
  const match = /^backups\/wabio-(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z\.sql\.gz\.age$/.exec(key)
  if (!match) return NaN
  const [, y, m, d, h, min, s] = match
  const stamp = y + '-' + m + '-' + d + 'T' + h + ':' + min + ':' + s + '.000Z'
  const t = Date.parse(stamp)
  return Number.isFinite(t) && new Date(t).toISOString() === stamp ? t : NaN
}

// Only exact names in our namespace can ever be returned. Both the name AND R2's
// modification date must have expired. Missing, stale or incomplete inventory fails closed.
function inspectBucket(list, now = Date.now()) {
  if (list?.IsTruncated || !Array.isArray(list?.Contents)) throw new Error('Incomplete R2 inventory')
  const fresh = []
  const expired = []
  for (const { Key, LastModified, Size } of list.Contents) {
    if (typeof Key !== 'string' || typeof LastModified !== 'string') continue
    const stamp = snapshotTime(Key)
    const stored = Date.parse(LastModified)
    if (!Number.isFinite(stamp) || !Number.isFinite(stored)) continue
    if (stamp < now - retention && stored < now - retention) expired.push(Key)
    if (stamp >= now - maxAge && stamp <= now && stored >= now - maxAge &&
        stored <= now + 60_000 && Number.isSafeInteger(Size) && Size > minSize) fresh.push(Key)
  }
  if (!fresh.length) throw new Error('No recent Wabio backup in R2 within 8 hours')
  return { latest: fresh.sort().at(-1), expired }
}

async function main([mode, key]) {
  if (mode === 'validate' || mode === 'pipe') {
    if (mode === 'pipe' && process.stdout.isTTY) throw new Error('Refusing to print database contents')
    const discard = new Writable({ write(chunk, encoding, done) { done() } })
    await pipeline(process.stdin, checkDump(), mode === 'pipe' ? process.stdout : discard)
  } else if (mode === 'latest' || mode === 'expire') {
    const { latest, expired } = inspectBucket(JSON.parse(fs.readFileSync(0, 'utf8')))
    if (mode === 'latest') return console.log(latest)
    if (latest !== key) throw new Error('Latest object does not match the verified upload')
    for (const item of expired) console.log(item)
  } else {
    throw new Error('Expected validate, pipe, latest or expire')
  }
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error instanceof SyntaxError ? 'Invalid R2 inventory' : error.message)
  process.exitCode = 1
})
module.exports = { checkDump, inspectBucket }
