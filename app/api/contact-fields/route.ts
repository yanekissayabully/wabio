import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { isFieldType, parseOptions } from '@/lib/custom-fields'
import { gateLimit } from '@/lib/billing'
import { auth } from '@/lib/auth/server'
import { CACHE_SHORT_HEADERS } from '@/lib/cache'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: список кастомных полей контакта (настройка уровня CRM)
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const fields = await db.contactCustomField.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { order: 'asc' },
  })
  return Response.json({ fields }, { headers: CACHE_SHORT_HEADERS })
}

// POST: добавить новое поле — появится на всех карточках контактов компании
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const name = String(body?.name ?? '').trim()
  const type = isFieldType(body?.type) ? body.type : 'TEXT'
  const options = type === 'SELECT' ? parseOptions(body?.options) : []
  if (type === 'SELECT' && !options.length) return Response.json({ error: 'invalid_options', message: 'Для списка укажите хотя бы один вариант' }, { status: 400 })
  const description = typeof body?.description === 'string' ? body.description.trim() || null : null
  if (!name) return Response.json({ error: 'invalid_name' }, { status: 400 })
  const limitBlocked = await gateLimit(dbUser.companyId, 'customFields')
  if (limitBlocked) return limitBlocked

  let groupId: string | null = null
  if (typeof body?.groupId === 'string' && body.groupId) {
    const group = await db.contactFieldGroup.findUnique({ where: { id: body.groupId } })
    if (group && group.companyId === dbUser.companyId) groupId = group.id
  }

  const count = await db.contactCustomField.count({ where: { companyId: dbUser.companyId } })
  const field = await db.contactCustomField.create({
    data: { companyId: dbUser.companyId, name, type, options, order: count, description, groupId },
  })
  return Response.json({ ok: true, field })
}
