import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { db } from '@/lib/db'

// Действие «Отправить webhook»: POST JSON со сделкой и клиентом на адрес компании (Google Sheets через Make/Zapier,
// своя 1С, телеграм-бот и т.п.). Адрес задаёт пользователь, поэтому защищаемся от запросов во внутреннюю сеть:
// только https, без IP-адресов и имён, которые указывают на локальные и частные сети.

function isPrivateIp(ip: string) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase()
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:')
  }
  const [a, b] = ip.split('.').map(Number)
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
}

export async function checkWebhookUrl(raw: string): Promise<string | null> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return 'Неверный адрес'
  }
  if (url.protocol !== 'https:') return 'Адрес должен начинаться с https://'
  if (url.username || url.password) return 'Адрес не должен содержать логин и пароль'
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return 'Укажите адрес сервиса по имени, не IP'
  try {
    const addrs = await lookup(host, { all: true })
    if (addrs.some((a) => isPrivateIp(a.address))) return 'Адрес указывает во внутреннюю сеть'
  } catch {
    return 'Не удалось найти такой адрес'
  }
  return null
}

export async function postAutomationWebhook(url: string, ctx: { companyId: string; contactId: string; messageId?: string }) {
  const problem = await checkWebhookUrl(url)
  if (problem) throw new Error(problem)
  const [contact, deal] = await Promise.all([
    db.contact.findUnique({ where: { id: ctx.contactId }, select: { id: true, name: true, waId: true, username: true, channel: true } }),
    db.deal.findFirst({ where: { contactId: ctx.contactId }, orderBy: { createdAt: 'desc' }, select: { id: true, title: true, budget: true, pipelineStage: { select: { name: true, pipeline: { select: { name: true } } } }, assignee: { select: { name: true, email: true } } } }),
  ])
  const phone = contact && /^\d+$/.test(contact.waId) ? `+${contact.waId}` : null
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Wabio-Automation/1.0' },
    body: JSON.stringify({
      event: ctx.messageId ?? null,
      at: new Date().toISOString(),
      contact: contact ? { id: contact.id, name: contact.name, phone, username: contact.username, channel: contact.channel } : null,
      deal: deal ? { id: deal.id, title: deal.title, budget: deal.budget, stage: deal.pipelineStage.name, pipeline: deal.pipelineStage.pipeline.name, assignee: deal.assignee?.name || deal.assignee?.email || null } : null,
    }),
    redirect: 'error', // без переходов: редирект мог бы увести запрос во внутреннюю сеть
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`сервис ответил ${res.status}`)
}
