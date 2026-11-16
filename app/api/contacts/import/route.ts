import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { gateLimit } from '@/lib/billing'
import { auth } from '@/lib/auth/server'
import { colorForIndex, MAX_TAGS_PER_ENTITY } from '@/lib/tags'
import { normalizeWaId } from '@/lib/phone'

export const runtime = 'nodejs'
export const maxDuration = 60

type Mapping = Record<string, 'waId' | 'name' | 'tags' | 'skip'>

// POST: массовый импорт контактов из уже распарсенного на клиенте CSV.
// Клиент присылает сырые строки + сопоставление "колонка → поле CRM" —
// именно то, что настраивается в модалке импорта (см. components/import-modal.tsx).
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const companyId = dbUser.companyId

  const body = await req.json().catch(() => null)
  const rows: string[][] = Array.isArray(body?.rows) ? body.rows : []
  const mapping: Mapping = body?.mapping ?? {}
  const tagName: string = String(body?.tagName ?? '').trim()
  const updateExisting = !!body?.updateExisting
  if (rows.length === 0) return Response.json({ error: 'no_rows' }, { status: 400 })
  const limitBlocked = await gateLimit(companyId, 'contacts', rows.length)
  if (limitBlocked) return limitBlocked

  const waIdCol = Object.entries(mapping).find(([, v]) => v === 'waId')?.[0]
  if (waIdCol === undefined) return Response.json({ error: 'no_phone_column', message: 'Сопоставьте хотя бы одну колонку с полем "Телефон"' }, { status: 400 })
  const nameCol = Object.entries(mapping).find(([, v]) => v === 'name')?.[0]
  const tagsCol = Object.entries(mapping).find(([, v]) => v === 'tags')?.[0]

  // Один и тот же тег переиспользуем для всех строк импорта — не гоняем
  // find-or-create в цикле, кладём в кэш по имени.
  const tagCache = new Map<string, string>() // name(lowercase) -> tagId
  async function resolveTag(name: string): Promise<string | null> {
    const key = name.trim().toLowerCase()
    if (!key) return null
    if (tagCache.has(key)) return tagCache.get(key)!
    let tag = await db.tag.findFirst({ where: { companyId, name: { equals: name.trim(), mode: 'insensitive' } } })
    if (!tag) {
      const count = await db.tag.count({ where: { companyId } })
      tag = await db.tag.create({ data: { companyId, name: name.trim(), color: colorForIndex(count) } })
    }
    tagCache.set(key, tag.id)
    return tag.id
  }

  let created = 0
  let updated = 0
  let skipped = 0
  const errors: { row: number; message: string }[] = []

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const waId = normalizeWaId(String(row[Number(waIdCol)] ?? ''))
    if (!waId || waId.length < 8) { errors.push({ row: i + 1, message: 'Нет корректного номера телефона' }); skipped++; continue }
    const name = nameCol !== undefined ? String(row[Number(nameCol)] ?? '').trim() || null : null

    const tagNames = new Set<string>()
    if (tagName) tagNames.add(tagName)
    if (tagsCol !== undefined) {
      String(row[Number(tagsCol)] ?? '').split(/[;,]/).map((t) => t.trim()).filter(Boolean).forEach((t) => tagNames.add(t))
    }

    const existing = await db.contact.findUnique({ where: { companyId_waId: { companyId, waId } } })
    let contactId: string
    if (existing) {
      if (!updateExisting) { skipped++; continue }
      if (name) await db.contact.update({ where: { id: existing.id }, data: { name } })
      contactId = existing.id
      updated++
    } else {
      const contact = await db.contact.create({ data: { companyId, waId, name } })
      contactId = contact.id
      created++
    }

    if (tagNames.size > 0) {
      const currentCount = await db.contactTag.count({ where: { contactId } })
      let slotsLeft = MAX_TAGS_PER_ENTITY - currentCount
      for (const tn of tagNames) {
        if (slotsLeft <= 0) break
        const tagId = await resolveTag(tn)
        if (!tagId) continue
        const already = await db.contactTag.findUnique({ where: { contactId_tagId: { contactId, tagId } } })
        if (already) continue
        await db.contactTag.create({ data: { contactId, tagId } })
        slotsLeft--
      }
    }
  }

  return Response.json({ ok: true, created, updated, skipped, errors: errors.slice(0, 50) })
}
