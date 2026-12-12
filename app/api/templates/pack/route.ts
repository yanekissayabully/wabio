import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { canManageTemplates } from '@/lib/permissions'
import { createMetaTemplate } from '@/lib/template-create'
import { TEMPLATE_PACKS } from '@/lib/template-packs'

export const runtime = 'nodejs'

// GET → { packs }: готовые наборы шаблонов (lib/template-packs.ts).
export async function GET() {
  return Response.json({ packs: TEMPLATE_PACKS })
}

// POST { whatsappAccountId, pack, keys? } → { created, skipped, failed }: отправить набор шаблонов на модерацию Meta.
// Шаблон с тем же названием на этом номере пропускаем, чтобы повторное нажатие не плодило дубли.
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!canManageTemplates(dbUser)) return Response.json({ error: 'forbidden', message: 'Создавать шаблоны могут только РОП и администраторы' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const pack = TEMPLATE_PACKS.find((p) => p.key === body?.pack)
  if (!pack) return Response.json({ error: 'invalid_pack', message: 'Набор не найден' }, { status: 400 })
  const account = await db.whatsAppAccount.findUnique({ where: { id: String(body?.whatsappAccountId ?? '') } })
  if (!account || account.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })

  const keys = Array.isArray(body?.keys) ? new Set((body.keys as unknown[]).map(String)) : null
  const existing = new Set((await db.template.findMany({ where: { whatsappAccountId: account.id, language: 'ru' }, select: { displayName: true } })).map((t) => (t.displayName ?? '').toLowerCase()))

  const created: string[] = []
  const skipped: string[] = []
  const failed: { name: string; message: string }[] = []
  for (const t of pack.templates) {
    if (keys && !keys.has(t.key)) continue
    if (existing.has(t.displayName.toLowerCase())) { skipped.push(t.displayName); continue }
    const r = await createMetaTemplate(dbUser.companyId, account, { displayName: t.displayName, language: 'ru', category: t.category, text: t.text })
    if (r.ok) created.push(t.displayName)
    else failed.push({ name: t.displayName, message: r.message })
  }
  return Response.json({ created, skipped, failed })
}
