import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { CACHE_SHORT_HEADERS } from '@/lib/cache'
import { createMetaTemplate } from '@/lib/template-create'
import { canManageTemplates } from '@/lib/permissions'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email } })
}

// GET: шаблоны компании (из нашей базы — статус держится в актуальном
// состоянии вебхуком message_template_status_update)
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const templates = await db.template.findMany({
    where: { companyId: dbUser.companyId },
    orderBy: { createdAt: 'desc' },
    include: { whatsappAccount: { select: { displayPhoneNumber: true } } },
  })
  return Response.json({
    templates: templates.map((t) => ({ ...t, displayPhoneNumber: t.whatsappAccount.displayPhoneNumber ?? '—' })),
  }, { headers: CACHE_SHORT_HEADERS })
}

// POST: создать новый шаблон сообщения — уходит в Meta на модерацию.
// Технический name (латиница/цифры/_, обязательное требование Graph API) —
// не вводится руками, а автогенерируется транслитерацией из displayName
// (см. lib/templates.ts): менеджеру не нужно придумывать английский slug
// самому, только понятное название на своём языке.
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!canManageTemplates(dbUser)) {
    return Response.json({ error: 'forbidden', message: 'Создавать шаблоны могут только РОП и администраторы' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const { whatsappAccountId, displayName, language, category, text } = body ?? {}
  if (!whatsappAccountId || !displayName || !language || !category || !text) {
    return Response.json({ error: 'missing_fields', message: 'Заполните все поля' }, { status: 400 })
  }

  const account = await db.whatsAppAccount.findUnique({ where: { id: whatsappAccountId } })
  if (!account || account.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }

  const r = await createMetaTemplate(dbUser.companyId, account, { displayName, language, category, text })
  if (!r.ok) return Response.json({ error: 'meta_error', message: r.message, details: r.details }, { status: 400 })
  const template = r.template

  return Response.json({ ok: true, template })
}
