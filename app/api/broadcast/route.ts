import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { gateAddon } from '@/lib/billing'
import { auth } from '@/lib/auth/server'
import { sendWhatsAppMessage } from '@/lib/whatsapp'
import { markWaitingClient } from '@/lib/chat-status'
import { extractTemplateVariables, type BroadcastVarBinding } from '@/lib/templates'
import { decryptToken } from '@/lib/token-crypto'

export const runtime = 'nodejs'

function parseBindings(raw: unknown): BroadcastVarBinding[] | null {
  if (!Array.isArray(raw)) return null
  const out: BroadcastVarBinding[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null
    const mode = (item as any).mode
    if (mode === 'fixed') out.push({ mode: 'fixed', value: String((item as any).value ?? '') })
    else if (mode === 'contactName') out.push({ mode: 'contactName' })
    else if (mode === 'contactPhone') out.push({ mode: 'contactPhone' })
    else if (mode === 'contactField' && typeof (item as any).fieldId === 'string') out.push({ mode: 'contactField', fieldId: (item as any).fieldId })
    else if (mode === 'dealField' && typeof (item as any).fieldId === 'string') out.push({ mode: 'dealField', fieldId: (item as any).fieldId })
    else return null
  }
  return out
}

// POST: рассылка одобренного шаблона по выбранным контактам.
// Шаблон уже привязан к конкретному WhatsAppAccount (номеру), с него и шлём.
// Значения переменных — персональные по каждому получателю: каждая
// переменная привязана к источнику (имя/телефон контакта, кастомное поле
// контакта или сделки, либо фиксированный текст на всех).
export async function POST(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const addonBlocked = await gateAddon(dbUser.companyId, 'broadcasts')
  if (addonBlocked) return addonBlocked

  const body = await req.json().catch(() => null)
  const templateId = String(body?.templateId ?? '')
  const contactIds: string[] = Array.isArray(body?.contactIds) ? body.contactIds : []
  const bindings = parseBindings(body?.variables)
  if (!templateId || contactIds.length === 0 || !bindings) {
    return Response.json({ error: 'missing_fields', message: 'Нужны templateId, хотя бы один contactId и переменные' }, { status: 400 })
  }

  const template = await db.template.findUnique({ where: { id: templateId }, include: { whatsappAccount: true } })
  if (!template || template.companyId !== dbUser.companyId) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }
  if (template.whatsappAccount.accessToken) template.whatsappAccount.accessToken = decryptToken(template.whatsappAccount.accessToken)
  if (template.status !== 'APPROVED') {
    return Response.json({ error: 'not_approved', message: 'Шаблон ещё не одобрен Meta' }, { status: 400 })
  }
  const expectedVars = extractTemplateVariables(template.body)
  if (bindings.length !== expectedVars.length) {
    return Response.json({ error: 'variables_mismatch', message: `В шаблоне ${expectedVars.length} переменных, передано: ${bindings.length}` }, { status: 400 })
  }

  // Свежая сделка контакта — для полей сделки. Привязки "получатель = вот
  // эта конкретная сделка" в рассылке нет, берём последнюю созданную.
  const contacts = await db.contact.findMany({
    // Рассылка идёт шаблонами WhatsApp — Instagram-контакты в неё не попадают.
    where: { id: { in: contactIds }, companyId: dbUser.companyId, channel: 'WHATSAPP' },
    include: {
      customValues: true,
      deals: { orderBy: { createdAt: 'desc' }, take: 1, include: { customValues: true } },
    },
  })

  function resolve(binding: BroadcastVarBinding, contact: (typeof contacts)[number]): string {
    switch (binding.mode) {
      case 'fixed': return binding.value
      case 'contactName': return contact.name || ''
      case 'contactPhone': return contact.waId ? `+${contact.waId}` : ''
      case 'contactField': return contact.customValues.find((v) => v.fieldId === binding.fieldId)?.value || ''
      case 'dealField': return contact.deals[0]?.customValues.find((v) => v.fieldId === binding.fieldId)?.value || ''
    }
  }

  // Broadcast — карточка этой рассылки, к ней привязывается результат по
  // каждому получателю, чтобы потом можно было открыть сводный отчёт
  // ("История рассылок"), а не только сиюминутный тост "отправлено X".
  const broadcast = await db.broadcast.create({
    data: { companyId: dbUser.companyId, templateId: template.id, createdById: dbUser.id },
  })

  const results: { contactId: string; ok: boolean; error?: string }[] = []
  for (const contact of contacts) {
    const values = bindings.map((b) => resolve(b, contact))
    // Пустое значение (не нашлось поле/сделка у этого контакта) — отправлять
    // шаблон с дырой в тексте хуже, чем пропустить получателя и сказать об
    // этом прямо; Meta к тому же сама отклоняет пустые параметры.
    if (values.some((v) => !v)) {
      results.push({ contactId: contact.id, ok: false, error: 'missing_personalization_data' })
      await db.broadcastRecipient.create({
        data: { broadcastId: broadcast.id, contactId: contact.id, status: 'SKIPPED', error: 'missing_personalization_data' },
      })
      continue
    }

    let renderedBody = template.body
    expectedVars.forEach((n, i) => { renderedBody = renderedBody?.replaceAll(`{{${n}}}`, values[i] ?? '') ?? renderedBody })

    const result = await sendWhatsAppMessage(template.whatsappAccount, contact.waId, {
      type: 'template',
      name: template.name,
      language: template.language,
      variables: values,
    })
    let messageId: string | null = null
    if (result.ok) {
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
          automated: true,
        },
      })
      messageId = message.id
      await db.contact.update({ where: { id: contact.id }, data: { lastMessageAt: new Date() } })
      await markWaitingClient(contact.id)
    }
    const errorMessage = result.ok ? undefined : (result.error as any)?.message
    results.push({ contactId: contact.id, ok: result.ok, error: errorMessage })
    await db.broadcastRecipient.create({
      data: { broadcastId: broadcast.id, contactId: contact.id, status: result.ok ? 'SENT' : 'FAILED', messageId, error: errorMessage ?? null },
    })
  }

  const sent = results.filter((r) => r.ok).length
  const skipped = results.filter((r) => r.error === 'missing_personalization_data').length
  return Response.json({ ok: true, broadcastId: broadcast.id, sent, failed: results.length - sent - skipped, skipped, results })
}
