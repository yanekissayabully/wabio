import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { colorForIndex, MAX_TAGS_PER_ENTITY } from '@/lib/tags'
import { normalizeWaId } from '@/lib/phone'

export const runtime = 'nodejs'
export const maxDuration = 60

type FixedField = 'waId' | 'contactName' | 'title' | 'stage' | 'assignee' | 'budget' | 'source' | 'channel' | 'tags' | 'skip'
type Mapping = Record<string, FixedField | `custom:${string}`>

// POST: массовый импорт сделок из уже распарсенного на клиенте CSV — то же,
// что и импорт контактов, но с сопоставлением этапа/ответственного/доп.
// полей компании (см. components/import-modal.tsx).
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
  const defaultStageId: string | undefined = body?.defaultStageId || undefined
  const defaultAssigneeId: string | null = body?.defaultAssigneeId || null
  if (rows.length === 0) return Response.json({ error: 'no_rows' }, { status: 400 })

  const [stages, members] = await Promise.all([
    db.pipelineStage.findMany({ where: { companyId } }),
    db.user.findMany({ where: { companyId } }),
  ])
  const fallbackStage = stages.find((s) => s.id === defaultStageId) ?? stages.find((s) => !s.isWon && !s.isLost)
  if (!fallbackStage) return Response.json({ error: 'no_stages', message: 'В воронке нет ни одного этапа' }, { status: 400 })
  const stageByName = new Map(stages.map((s) => [s.name.trim().toLowerCase(), s]))
  const memberByNameOrEmail = new Map<string, string>()
  for (const m of members) {
    memberByNameOrEmail.set(m.email.toLowerCase(), m.id)
    if (m.name) memberByNameOrEmail.set(m.name.trim().toLowerCase(), m.id)
  }

  const colFor = (target: FixedField | `custom:${string}`) => Object.entries(mapping).find(([, v]) => v === target)?.[0]
  const waIdCol = colFor('waId')
  if (waIdCol === undefined) return Response.json({ error: 'no_phone_column', message: 'Сопоставьте хотя бы одну колонку с полем "Телефон контакта"' }, { status: 400 })
  const contactNameCol = colFor('contactName')
  const titleCol = colFor('title')
  const stageCol = colFor('stage')
  const assigneeCol = colFor('assignee')
  const budgetCol = colFor('budget')
  const sourceCol = colFor('source')
  const channelCol = colFor('channel')
  const tagsCol = colFor('tags')
  const customCols = Object.entries(mapping).filter(([, v]) => v.startsWith('custom:')) as [string, `custom:${string}`][]

  const tagCache = new Map<string, string>()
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
    if (!waId || waId.length < 8) { errors.push({ row: i + 1, message: 'Нет корректного номера телефона контакта' }); skipped++; continue }

    const contactName = contactNameCol !== undefined ? String(row[Number(contactNameCol)] ?? '').trim() || null : null
    let contact = await db.contact.findUnique({ where: { companyId_waId: { companyId, waId } } })
    if (!contact) {
      contact = await db.contact.create({ data: { companyId, waId, name: contactName } })
    } else if (contactName && updateExisting) {
      await db.contact.update({ where: { id: contact.id }, data: { name: contactName } })
    }

    const title = (titleCol !== undefined ? String(row[Number(titleCol)] ?? '').trim() : '') || contactName || `+${waId}`

    let stage = fallbackStage
    if (stageCol !== undefined) {
      const raw = String(row[Number(stageCol)] ?? '').trim().toLowerCase()
      stage = (raw && stageByName.get(raw)) || fallbackStage
    }

    let assigneeId: string | null = defaultAssigneeId
    if (assigneeCol !== undefined) {
      const raw = String(row[Number(assigneeCol)] ?? '').trim().toLowerCase()
      assigneeId = (raw && memberByNameOrEmail.get(raw)) || defaultAssigneeId
    }

    let budget: number | null = null
    if (budgetCol !== undefined) {
      const n = Number(String(row[Number(budgetCol)] ?? '').replace(/[^0-9.]/g, ''))
      if (Number.isFinite(n) && n > 0) budget = Math.round(n)
    }

    const source = sourceCol !== undefined ? String(row[Number(sourceCol)] ?? '').trim() || null : null
    const channel = channelCol !== undefined ? String(row[Number(channelCol)] ?? '').trim() || null : null

    // "Обновлять существующие" для сделок означает: если у контакта уже есть
    // открытая (не won/lost) сделка — обновляем её, а не плодим дубли при
    // повторном импорте одного и того же списка.
    let deal = updateExisting
      ? await db.deal.findFirst({ where: { contactId: contact.id, pipelineStage: { isWon: false, isLost: false } } })
      : null

    // Строка в закрытом этапе — ставим дату закрытия, иначе аналитика не увидит выигранную/проигранную сделку.
    const closed = stage.isWon ? { wonAt: new Date(), chatStatus: 'CLOSED' as const } : stage.isLost ? { lostAt: new Date(), chatStatus: 'CLOSED' as const } : {}
    if (deal) {
      await db.deal.update({ where: { id: deal.id }, data: { title, stageId: stage.id, assigneeId, budget: budget ?? undefined, source: source ?? undefined, channel: channel ?? undefined, ...closed } })
      updated++
    } else {
      deal = await db.deal.create({
        data: { companyId, contactId: contact.id, title, stageId: stage.id, assigneeId, assignedAt: assigneeId ? new Date() : null, budget, source, channel, ...closed },
      })
      created++
    }

    for (const [col, target] of customCols) {
      const fieldId = target.slice('custom:'.length)
      const value = String(row[Number(col)] ?? '').trim()
      if (!value) continue
      await db.dealCustomValue.upsert({
        where: { dealId_fieldId: { dealId: deal.id, fieldId } },
        update: { value },
        create: { dealId: deal.id, fieldId, value },
      })
    }

    const tagNames = new Set<string>()
    if (tagName) tagNames.add(tagName)
    if (tagsCol !== undefined) {
      String(row[Number(tagsCol)] ?? '').split(/[;,]/).map((t) => t.trim()).filter(Boolean).forEach((t) => tagNames.add(t))
    }
    if (tagNames.size > 0) {
      const currentCount = await db.dealTag.count({ where: { dealId: deal.id } })
      let slotsLeft = MAX_TAGS_PER_ENTITY - currentCount
      for (const tn of tagNames) {
        if (slotsLeft <= 0) break
        const tagId = await resolveTag(tn)
        if (!tagId) continue
        const already = await db.dealTag.findUnique({ where: { dealId_tagId: { dealId: deal.id, tagId } } })
        if (already) continue
        await db.dealTag.create({ data: { dealId: deal.id, tagId } })
        slotsLeft--
      }
    }
  }

  return Response.json({ ok: true, created, updated, skipped, errors: errors.slice(0, 50) })
}
