import { NextRequest } from 'next/server'
import crypto from 'crypto'
import { db } from '@/lib/db'
import { gateLimit } from '@/lib/billing'
import { auth } from '@/lib/auth/server'
import { resend, MAIL_FROM } from '@/lib/resend'
import { CACHE_SHORT_HEADERS } from '@/lib/cache'

export const runtime = 'nodejs'

async function requireCompanyUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.user.findUnique({ where: { email: session.user.email }, include: { company: true } })
}

// GET: список сотрудников компании + неподтверждённые приглашения
export async function GET() {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const [users, invites] = await Promise.all([
    db.user.findMany({ where: { companyId: dbUser.companyId }, orderBy: { createdAt: 'asc' } }),
    db.invite.findMany({ where: { companyId: dbUser.companyId, acceptedAt: null }, orderBy: { createdAt: 'desc' } }),
  ])

  return Response.json({
    users: users.map((u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, isTeamLead: u.isTeamLead })),
    invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, token: i.token })),
  }, { headers: CACHE_SHORT_HEADERS })
}

// POST: создать приглашение — только OWNER/ADMIN
export async function POST(req: NextRequest) {
  const dbUser = await requireCompanyUser()
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (dbUser.role !== 'OWNER' && dbUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden', message: 'Приглашать могут только владелец или администратор' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const email = String(body?.email ?? '').trim().toLowerCase()
  const requestedRole = ['OWNER', 'ADMIN', 'AGENT'].includes(body?.role) ? body.role : 'AGENT'
  if (!email || !email.includes('@')) {
    return Response.json({ error: 'invalid_email' }, { status: 400 })
  }
  // Иерархия: пригласить владельцем может только владелец.
  if (requestedRole === 'OWNER' && dbUser.role !== 'OWNER') {
    return Response.json({ error: 'forbidden', message: 'Приглашать с ролью «Владелец» может только владелец компании' }, { status: 403 })
  }
  const role = requestedRole
  const seatsBlocked = await gateLimit(dbUser.companyId, 'seats')
  if (seatsBlocked) return seatsBlocked

  const alreadyMember = await db.user.findUnique({ where: { email } })
  if (alreadyMember) {
    return Response.json({ error: 'already_a_user', message: 'Этот email уже зарегистрирован в Wabio' }, { status: 400 })
  }

  const token = crypto.randomBytes(24).toString('hex')
  const invite = await db.invite.create({ data: { companyId: dbUser.companyId, email, role, token } })

  const origin = req.headers.get('origin') || 'https://wabio.kz'
  const inviteLink = `${origin}/signup?invite=${invite.token}`

  let emailSent = false
  try {
    const { error: sendError } = await resend.emails.send({
      from: MAIL_FROM,
      to: email,
      subject: `${dbUser.name || dbUser.email} приглашает вас в Wabio`,
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
          <h2 style="margin:0 0 12px">Вас пригласили в «${dbUser.company.name}»</h2>
          <p style="color:#555;line-height:1.6">${dbUser.name || dbUser.email} приглашает вас присоединиться к рабочему пространству <b>${dbUser.company.name}</b> в Wabio — платформе для WhatsApp Business API.</p>
          <p style="margin:24px 0"><a href="${inviteLink}" style="background:#22c55e;color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:600">Присоединиться</a></p>
          <p style="color:#999;font-size:12px">Если кнопка не работает, скопируйте ссылку: ${inviteLink}</p>
        </div>`,
    })
    emailSent = !sendError
    if (sendError) console.error('Resend send error:', sendError)
  } catch (err) {
    console.error('Resend send exception:', err)
  }

  return Response.json({ ok: true, inviteLink, emailSent })
}
