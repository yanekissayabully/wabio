import { db } from '@/lib/db'
import { resend, MAIL_FROM } from '@/lib/resend'
import type { PlatformRole } from '@prisma/client'

// Письмо команде самой платформы Wabio (PlatformUser): тревоги мониторинга, заявки с сайта.
// Ошибку отправки не пробрасываем — письмо не должно ломать то, что его вызвало.
export async function mailPlatformTeam(roles: PlatformRole[], subject: string, text: string): Promise<boolean> {
  try {
    if (!process.env.RESEND_API_KEY) return false
    const staff = await db.platformUser.findMany({ where: { role: { in: roles } }, select: { email: true } })
    if (!staff.length) return false
    await resend.emails.send({ from: MAIL_FROM, to: staff.map((s) => s.email), subject, text })
    return true
  } catch (e) {
    console.error('platform mail failed:', e)
    return false
  }
}
