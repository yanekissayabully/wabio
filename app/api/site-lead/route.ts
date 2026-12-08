import { NextRequest, after } from 'next/server'
import { db } from '@/lib/db'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { mailPlatformTeam } from '@/lib/platform-mail'

export const runtime = 'nodejs'

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || null

// POST: заявка с публичного сайта (components/site-lead-form.tsx). Без входа, поэтому — лимит по IP и ловушка для ботов.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return Response.json({ error: 'bad_request' }, { status: 400 })
  // Ботам, заполнившим скрытое поле, отвечаем «ок», ничего не сохраняя.
  if (str(body.website, 200)) return Response.json({ ok: true })

  const name = str(body.name, 200)
  const email = str(body.email, 200)
  const phone = str(body.phone, 50)
  if (!name || (!email && !phone)) return Response.json({ error: 'missing_fields' }, { status: 400 })
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: 'bad_email' }, { status: 400 })

  const ip = await getClientIp()
  if (!(await checkRateLimit(`site-lead:${ip}`, 5, 3600e3))) return Response.json({ error: 'rate_limited' }, { status: 429 })

  const lead = await db.siteLead.create({
    data: {
      kind: body.kind === 'partner' ? 'partner' : 'contact',
      name,
      email,
      phone,
      company: str(body.company, 200),
      subject: str(body.subject, 200),
      message: str(body.message, 3000),
      locale: ['kk', 'en'].includes(body.locale) ? body.locale : 'ru',
      page: str(body.page, 200),
    },
  })

  const kindLabel = lead.kind === 'partner' ? 'Партнёрская заявка' : 'Заявка с сайта'
  const lines = [
    `${kindLabel} — ${lead.name}`,
    lead.company && `Компания: ${lead.company}`,
    lead.phone && `Телефон: ${lead.phone}`,
    lead.email && `Email: ${lead.email}`,
    lead.message && `\n${lead.message}`,
    `\nСтраница: ${lead.page ?? '—'} · язык: ${lead.locale}`,
    'Все заявки — в админ-панели: https://wabio.kz/admin',
  ].filter(Boolean)
  // Письмо — после ответа посетителю, чтобы форма не ждала почтовый сервис.
  after(() => mailPlatformTeam(['OWNER', 'ADMIN', 'SUPPORT'], `Wabio: ${kindLabel.toLowerCase()} — ${lead.name}`, lines.join('\n')))

  return Response.json({ ok: true })
}
