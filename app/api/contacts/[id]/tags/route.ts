import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { colorForIndex, MAX_TAGS_PER_ENTITY } from '@/lib/tags'

export const runtime = 'nodejs'

// POST: навесить тег на контакт — по имени (найдёт/заведёт на лету) или tagId.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const contact = await db.contact.findUnique({ where: { id } })
  if (!contact || contact.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  let tag = null as Awaited<ReturnType<typeof db.tag.findFirst>>

  if (typeof body?.tagId === 'string' && body.tagId) {
    tag = await db.tag.findUnique({ where: { id: body.tagId } })
    if (!tag || tag.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })
  } else {
    const name = String(body?.name ?? '').trim()
    if (!name) return Response.json({ error: 'invalid_name' }, { status: 400 })
    if (name.length > 40) return Response.json({ error: 'name_too_long', message: 'Название тега не длиннее 40 символов' }, { status: 400 })
    tag = await db.tag.findFirst({ where: { companyId: dbUser.companyId, name: { equals: name, mode: 'insensitive' } } })
    if (!tag) {
      const count = await db.tag.count({ where: { companyId: dbUser.companyId } })
      tag = await db.tag.create({ data: { companyId: dbUser.companyId, name, color: colorForIndex(count) } })
    }
  }

  const currentCount = await db.contactTag.count({ where: { contactId: id } })
  const already = await db.contactTag.findUnique({ where: { contactId_tagId: { contactId: id, tagId: tag.id } } })
  if (!already && currentCount >= MAX_TAGS_PER_ENTITY) {
    return Response.json({ error: 'too_many_tags', message: `На одном контакте — не больше ${MAX_TAGS_PER_ENTITY} тегов` }, { status: 400 })
  }

  await db.contactTag.upsert({ where: { contactId_tagId: { contactId: id, tagId: tag.id } }, update: {}, create: { contactId: id, tagId: tag.id } })
  return Response.json({ ok: true, tag })
}
