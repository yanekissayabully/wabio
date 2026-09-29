import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { sendWhatsAppMessage } from '@/lib/whatsapp'
import { extractTemplateVariables } from '@/lib/templates'
import { markWaitingClient } from '@/lib/chat-status'
import { decryptToken } from '@/lib/token-crypto'

export const runtime = 'nodejs'

// POST: отправить одобренный шаблон одному контакту прямо из чата (не
// рассылка) — с подстановкой значений переменных {{1}}, {{2}}… Раньше
// шаблон вообще нельзя было отправить иначе как массовой рассылкой из
// Настроек — этой ручки просто не существовало.
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const contactId = String(body?.contactId ?? '')
  const templateId = String(body?.templateId ?? '')
  const variables: string[] = Array.isArray(body?.variables) ? body.variables.map(String) : []
  if (!contactId || !templateId) return Response.json({ error: 'missing_fields', message: 'Нужны contactId и templateId' }, { status: 400 })

  const [contact, template] = await Promise.all([
    db.contact.findUnique({ where: { id: contactId } }),
    db.template.findUnique({ where: { id: templateId }, include: { whatsappAccount: true } }),
  ])
  if (!contact || contact.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!template || template.companyId !== dbUser.companyId) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (template.status !== 'APPROVED') return Response.json({ error: 'not_approved', message: 'Шаблон ещё не одобрен Meta' }, { status: 400 })
  if (template.whatsappAccount.accessToken) template.whatsappAccount.accessToken = decryptToken(template.whatsappAccount.accessToken)

  const expected = extractTemplateVariables(template.body)
  if (variables.length !== expected.length) {
    return Response.json({ error: 'variables_mismatch', message: `В шаблоне ${expected.length} переменных, передано значений: ${variables.length}` }, { status: 400 })
  }

  const result = await sendWhatsAppMessage(template.whatsappAccount, contact.waId, {
    type: 'template', name: template.name, language: template.language, variables,
  })
  if (!result.ok) {
    return Response.json({ error: 'send_failed', message: (result.error as any)?.message || 'Meta отклонила отправку', details: result.error }, { status: 400 })
  }

  // Для истории переписки показываем не сырой шаблон с {{1}}, а реально
  // отправленный текст с уже подставленными значениями.
  let renderedBody = template.body ?? template.displayName ?? template.name
  expected.forEach((n, i) => { renderedBody = renderedBody!.replaceAll(`{{${n}}}`, variables[i] ?? '') })

  const message = await db.message.create({
    data: {
      companyId: dbUser.companyId,
      whatsappAccountId: template.whatsappAccountId,
      contactId: contact.id,
      direction: 'OUTBOUND',
      waMessageId: result.waMessageId,
      type: 'template',
      body: renderedBody,
      status: 'sent',
      senderId: dbUser.id,
    },
  })
  await db.contact.update({ where: { id: contact.id }, data: { lastMessageAt: new Date() } })
  await markWaitingClient(contact.id)

  return Response.json({ ok: true, message: { id: message.id, body: renderedBody } })
}
