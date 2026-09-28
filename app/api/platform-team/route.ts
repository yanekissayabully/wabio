import { NextRequest } from 'next/server'
import crypto from 'crypto'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { resend, MAIL_FROM } from '@/lib/resend'

export const runtime = 'nodejs'

// Внутренняя команда Wabio — полностью отдельно от клиентских Company/User.
// Членство проверяется только по таблице PlatformUser (email), никакого
// флага на клиентском аккаунте больше нет.
async function requirePlatformUser() {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return null
  return db.platformUser.findUnique({ where: { email: session.user.email } })
}

// GET: список сотрудников Wabio + неподтверждённые приглашения
export async function GET() {
  const platformUser = await requirePlatformUser()
  if (!platformUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const [users, invites] = await Promise.all([
    db.platformUser.findMany({ orderBy: { createdAt: 'asc' } }),
    db.platformInvite.findMany({ where: { acceptedAt: null }, orderBy: { createdAt: 'desc' } }),
  ])

  return Response.json({
    users: users.map((u) => ({ id: u.id, email: u.email, name: u.name, role: u.role })),
    invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, token: i.token })),
  })
}

// POST: пригласить нового сотрудника Wabio — только OWNER/ADMIN
export async function POST(req: NextRequest) {
  const platformUser = await requirePlatformUser()
  if (!platformUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (platformUser.role !== 'OWNER' && platformUser.role !== 'ADMIN') {
    return Response.json({ error: 'forbidden', message: 'Приглашать могут только владелец или админ Wabio' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const email = String(body?.email ?? '').trim().toLowerCase()
  const role = ['OWNER', 'ADMIN', 'ACCOUNTANT', 'DEVELOPER', 'SUPPORT'].includes(body?.role) ? body.role : 'SUPPORT'
  if (!email || !email.includes('@')) {
    return Response.json({ error: 'invalid_email' }, { status: 400 })
  }

  const alreadyMember = await db.platformUser.findUnique({ where: { email } })
  if (alreadyMember) {
    return Response.json({ error: 'already_a_member', message: 'Этот email уже есть в команде Wabio' }, { status: 400 })
  }

  const token = crypto.randomBytes(24).toString('hex')
  const invite = await db.platformInvite.create({ data: { email, role, token } })

  const origin = req.headers.get('origin') || 'https://wabio.kz'
  const inviteLink = `${origin}/team/signup?invite=${invite.token}`

  let emailSent = false
  try {
    const { error: sendError } = await resend.emails.send({
      from: MAIL_FROM,
      to: email,
      subject: `${platformUser.name || platformUser.email} приглашает вас в команду Wabio`,
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
          <h2 style="margin:0 0 12px">Вас пригласили во внутреннюю команду Wabio</h2>
          <p style="color:#555;line-height:1.6">${platformUser.name || platformUser.email} приглашает вас присоединиться к команде Wabio (не CRM клиента, а сама платформа) с ролью «${role}».</p>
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
