const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { pipeline } = require('node:stream/promises')
const { Writable } = require('node:stream')
const { checkDump, inspectBucket } = require('./db-backup.cjs')

const header = '-- PostgreSQL database dump'
const footer = '-- PostgreSQL database dump complete'
const dump = [
  '--', header, '--', '\\restrict demo',
  'COPY public."Company" (id) FROM stdin;', 'demo', '\\.',
  'COPY public."Contact" (id) FROM stdin;', 'sample', '\\.',
  'COPY public."Message" (id, text) FROM stdin;', '1\tПривет, Персик!', '\\.',
  '--', footer, '--', '\\unrestrict demo', '',
].join('\n')

async function check(input, chunkBytes = 17) {
  const data = Buffer.from(input)
  const output = []
  function* chunks() {
    for (let i = 0; i < data.length; i += chunkBytes) yield data.subarray(i, i + chunkBytes)
  }
  await pipeline(chunks(), checkDump(), new Writable({ write(chunk, enc, done) { output.push(chunk); done() } }))
  assert.deepEqual(Buffer.concat(output), data)
}

test('Plain SQL is byte-for-byte intact across multi-byte characters, chunks and long rows', async () => {
  await check(dump, 1)
  await check(dump.replaceAll('\n', '\r\n'))
  await check(dump.replace('Привет', 'a'.repeat(1024 * 1024)), 4096)
})

test('Reject incomplete dumps, empty data, wrong schema, and COPY data resembling a trailer', async () => {
  for (const bad of [
    '', dump.replace(header, ''), dump.replace(footer, ''),
    dump.replace('demo\n\\.', '\n\\.'), dump.replace('sample\n', ''),
    dump.replace('public."Message"', 'other."Message"'),
    dump.slice(0, dump.lastIndexOf('\\.')) + footer + '\n',
    dump.replace('1\tПривет, Персик!', footer).slice(0, dump.lastIndexOf(footer) - 1),
  ]) await assert.rejects(check(bad), /Incomplete PostgreSQL dump/)
})

test('Restore validation never prints the input, even on failure', () => {
  for (const input of [dump, dump.replace(footer, '')]) {
    const result = spawnSync(process.execPath, [require.resolve('./db-backup.cjs'), 'validate'], { input, encoding: 'utf8' })
    assert.equal(result.status, input === dump ? 0 : 1)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /Персик/)
  }
})

const now = Date.parse('2026-12-17T10:00:00Z')
const key = stamp => 'backups/wabio-' + stamp + '.sql.gz.age'
function snapshot(hoursAgo, size = 200_000) {
  const date = new Date(now - hoursAgo * 3600_000).toISOString()
  return { Key: key(date.replace(/[-:]/g, '').replace('.000', '')), LastModified: date, Size: size }
}
const current = snapshot(1)
const old = snapshot(14 * 24 + 1)

test('Only exact, expired Wabio keys can be sent for deletion', () => {
  const protectedKeys = [
    'backups/', 'backups/000-customer.doc', old.Key + '.sha256', old.Key + '\n',
    old.Key.replace('backups/', 'backups/held/'), old.Key.replace('backups/', ''),
    old.Key + '\n' + old.Key, key('20260229T100000Z'), key('20260101T240000Z'),
  ]
  const Contents = [
    old, snapshot(14 * 24), snapshot(8), current, snapshot(-1),
    { ...old, Key: key('20260101T120000Z'), LastModified: current.LastModified },
    { ...old, Key: key('20260101T140000Z'), LastModified: 'invalid' },
    ...protectedKeys.map(Key => ({ ...old, Key })),
  ]
  assert.deepEqual(inspectBucket({ Contents }, now), { latest: current.Key, expired: [old.Key] })
})

test('A stale or incomplete inventory fails before cleanup', () => {
  for (const list of [
    null, {}, { IsTruncated: true, Contents: [current] }, { Contents: [] },
    { Contents: [old, snapshot(8.01)] }, { Contents: [snapshot(-1), snapshot(1, 100_000)] },
    { Contents: [{ ...current, LastModified: old.LastModified }] },
  ]) assert.throws(() => inspectBucket(list, now), /R2/)
  assert.equal(inspectBucket({ Contents: [snapshot(8)] }, now).latest, snapshot(8).Key)
})

test('Never generate a deletion plan for a different upload', () => {
  const latest = new Date().toISOString()
  const Key = key(latest.replace(/[-:]/g, '').slice(0, 15) + 'Z')
  const input = JSON.stringify({ Contents: [{ Key, LastModified: latest, Size: 101_000 }, snapshot(24 * 3650)] })
  const expire = id => spawnSync(process.execPath, [require.resolve('./db-backup.cjs'), 'expire', id], { input, encoding: 'utf8' })
  const mismatch = expire('wrong')
  assert.equal(mismatch.status, 1)
  assert.equal(mismatch.stdout, '')
  const success = expire(Key)
  assert.equal(success.status, 0)
  assert.equal(success.stdout.trim(), snapshot(24 * 3650).Key)
})
