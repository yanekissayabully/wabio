import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { CACHE_SHORT_HEADERS } from '@/lib/cache'
import { slugifyTemplateName, parseNamedTemplateBody } from '@/lib/templates'
import { canManageTemplates } from '@/lib/permissions'

export const runtime = 'nodejs'

const GRAPH_VERSION = 'v21.0'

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

  // Подбираем свободный технический slug в пределах компании — просто чтобы
  // не гонять заведомо обречённый запрос в Meta, если имя уже занято у нас же.
  const base = slugifyTemplateName(displayName)
  let name = base
  let suffix = 1
  while (await db.template.findFirst({ where: { companyId: dbUser.companyId, name, language } })) {
    suffix += 1
    name = `${base}_${suffix}`
  }

  // Менеджер может писать {{Имя}}, {{Номер}} вместо {{1}}, {{2}} — Meta
  // такое не примет, поэтому переводим в позиционный вид перед отправкой,
  // а подписи сохраняем отдельно, чтобы показывать их вместо голых номеров.
  const { body: positionalText, labels: variableLabels } = parseNamedTemplateBody(text)

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${account.wabaId}/message_templates`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${account.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, language, category, components: [{ type: 'BODY', text: positionalText }] }),
  })
  const json = await res.json()
  if (!res.ok) {
    console.error('Create template failed:', json)
    return Response.json({ error: 'meta_error', message: json.error?.error_user_msg || json.error?.message || 'Meta отклонила запрос', details: json }, { status: 400 })
  }

  const template = await db.template.create({
    data: {
      companyId: dbUser.companyId,
      whatsappAccountId: account.id,
      metaTemplateId: String(json.id),
      name,
      displayName,
      language,
      category: json.category || category,
      status: json.status === 'APPROVED' ? 'APPROVED' : 'PENDING',
      body: positionalText,
      variableLabels,
    },
  })

  return Response.json({ ok: true, template })
}
