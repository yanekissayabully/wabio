import { db } from '@/lib/db'
import { slugifyTemplateName, parseNamedTemplateBody } from '@/lib/templates'

const GRAPH_VERSION = 'v21.0'

type Account = { id: string; wabaId: string; accessToken: string | null }
export type NewTemplate = { displayName: string; language: string; category: string; text: string }

// Пример значения переменной для модерации Meta: шаблон с переменными без примеров Meta отклоняет.
export function sampleFor(label: string, i: number) {
  const l = label.toLowerCase()
  if (/имя|name|аты|клиент/.test(l)) return 'Айгерим'
  if (/сумм|цен|amount|сома/.test(l)) return '25 000 ₸'
  if (/дат|date|күн/.test(l)) return '14.02'
  if (/врем|интервал|time|уақыт/.test(l)) return '13:00–14:00'
  if (/адрес|address|мекен/.test(l)) return 'ул. Абая, 10'
  if (/номер|заказ|order|№/.test(l)) return '1024'
  if (/компан|магазин|company/.test(l)) return 'Wabio'
  return `пример ${i + 1}`
}

// Создаёт шаблон в Meta (уходит на модерацию) и сохраняет у нас. Технический name подбираем свободный в компании,
// {{Имя}} переводим в {{1}} и шлём Meta примеры значений.
export async function createMetaTemplate(companyId: string, account: Account, t: NewTemplate) {
  const base = slugifyTemplateName(t.displayName)
  let name = base
  let suffix = 1
  while (await db.template.findFirst({ where: { companyId, name, language: t.language } })) {
    suffix += 1
    name = `${base}_${suffix}`
  }
  const { body, labels } = parseNamedTemplateBody(t.text)
  const count = new Set(body.match(/\{\{\d+\}\}/g) ?? []).size
  const samples = Array.from({ length: count }, (_, i) => sampleFor(labels[i] ?? '', i))
  const component: Record<string, unknown> = { type: 'BODY', text: body }
  if (count) component.example = { body_text: [samples] }

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${account.wabaId}/message_templates`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${account.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, language: t.language, category: t.category, components: [component] }),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    console.error('Create template failed:', json)
    return { ok: false as const, message: (json.error?.error_user_msg || json.error?.message || 'Meta отклонила запрос') as string, details: json }
  }
  const template = await db.template.create({
    data: {
      companyId,
      whatsappAccountId: account.id,
      metaTemplateId: String(json.id),
      name,
      displayName: t.displayName,
      language: t.language,
      category: json.category || t.category,
      status: json.status === 'APPROVED' ? 'APPROVED' : 'PENDING',
      body,
      variableLabels: labels,
    },
  })
  return { ok: true as const, template }
}
