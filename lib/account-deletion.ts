import { db } from '@/lib/db'
import { sendPushToUsers } from '@/lib/push'
import { resend, MAIL_FROM } from '@/lib/resend'

// Удаление аккаунта по запросу самого сотрудника (требование App Store /
// Google Play: удаление должно запускаться из приложения).
//
// Порядок: сразу — доступ закрыт (сотрудник переносится в скрытую компанию,
// email обезличивается, сессии гасятся, открытые сделки и задачи снимаются с
// него, владельцу и админам уходит уведомление). Через DELETION_GRACE_DAYS
// дней cron стирает запись окончательно. В течение этого срока аккаунт можно
// вернуть вручную (см. restoreAccount ниже и поля deletion* у User).
export const DELETION_GRACE_DAYS = 14
export const QUARANTINE_SLUG = '__pending-deletion__'

export type DeletionActor = {
  id: string
  companyId: string
  role: string
  email: string
  name: string | null
  deletionRequestedAt: Date | null
}

export type DeletionStatus =
  | { mode: 'self'; companyName: string } // обычный сотрудник — удаляется только он сам
  | { mode: 'company'; companyName: string } // единственный в компании — вместе с компанией
  | { mode: 'blocked'; companyName: string } // владелец, в компании есть другие сотрудники

export async function deletionStatus(user: DeletionActor): Promise<DeletionStatus> {
  const [company, others, otherOwners] = await Promise.all([
    db.company.findUnique({ where: { id: user.companyId }, select: { name: true } }),
    db.user.count({ where: { companyId: user.companyId, id: { not: user.id } } }),
    db.user.count({ where: { companyId: user.companyId, id: { not: user.id }, role: 'OWNER' } }),
  ])
  const companyName = company?.name ?? ''
  if (others === 0) return { mode: 'company', companyName }
  if (user.role === 'OWNER' && otherOwners === 0) return { mode: 'blocked', companyName }
  return { mode: 'self', companyName }
}

type Failure = { error: string; status: number; message: string }

export async function requestAccountDeletion(user: DeletionActor, confirm: string): Promise<{ ok: true; mode: 'self' | 'company' } | Failure> {
  if (user.deletionRequestedAt) {
    return { error: 'already_requested', status: 409, message: 'Удаление уже запрошено' }
  }
  const status = await deletionStatus(user)
  if (status.mode === 'blocked') {
    return { error: 'transfer_ownership', status: 409, message: 'Сначала передайте роль владельца другому сотруднику (Настройки → Участники и роли)' }
  }
  // Защита от случайного нажатия: сотрудник вводит свой email, а тот, кто
  // удаляет всю компанию — название компании.
  const expected = status.mode === 'company' ? status.companyName : user.email
  if (confirm.trim().toLowerCase() !== expected.trim().toLowerCase()) {
    return { error: 'confirmation_mismatch', status: 400, message: 'Подтверждение не совпадает' }
  }

  const openDealsWhere = { assigneeId: user.id, pipelineStage: { isWon: false, isLost: false } }
  const openDeals = await db.deal.count({ where: openDealsWhere })
  const staff =
    status.mode === 'self'
      ? await db.user.findMany({
          where: { companyId: user.companyId, id: { not: user.id }, role: { in: ['OWNER', 'ADMIN'] } },
          select: { id: true, email: true },
        })
      : []

  const quarantine = await db.company.upsert({
    where: { slug: QUARANTINE_SLUG },
    update: {},
    create: { name: 'Pending deletion', slug: QUARANTINE_SLUG },
  })

  await db.$transaction([
    db.deal.updateMany({ where: openDealsWhere, data: { assigneeId: null, assignedAt: null } }),
    db.task.updateMany({ where: { assigneeId: user.id }, data: { assigneeId: null } }),
    db.pushToken.deleteMany({ where: { userId: user.id } }),
    db.user.update({
      where: { id: user.id },
      data: {
        companyId: quarantine.id,
        email: `deleted-${user.id}@deleted.invalid`,
        role: 'AGENT',
        isTeamLead: false,
        deletionRequestedAt: new Date(),
        deletionOriginalEmail: user.email,
        deletionOriginalCompanyId: user.companyId,
      },
    }),
  ])

  // Гасим сессии в Neon Auth (таблицы другого провайдера, не в Prisma-схеме).
  // Доступ уже закрыт обезличенным email, это страховка — ошибка не критична.
  try {
    await db.$executeRaw`DELETE FROM neon_auth.session WHERE "userId" IN (SELECT id FROM neon_auth."user" WHERE email = ${user.email})`
  } catch (e) {
    console.error('account deletion: could not revoke sessions', e)
  }

  if (staff.length > 0) await notifyStaff(user, staff, openDeals)
  return { ok: true, mode: status.mode }
}

async function notifyStaff(user: DeletionActor, staff: { id: string; email: string }[], openDeals: number) {
  const who = user.name || user.email
  const dealsLine = openDeals > 0 ? `Открытых сделок: ${openDeals} — они переведены в «без ответственного», распределите их заново.` : 'Открытых сделок у сотрудника не было.'
  try {
    await sendPushToUsers(staff.map((s) => s.id), {
      title: 'Сотрудник удалил аккаунт',
      body: `${who}. ${dealsLine}`,
      data: { path: '/inbox' },
    })
  } catch (e) {
    console.error('account deletion: push failed', e)
  }
  try {
    await resend.emails.send({
      from: MAIL_FROM,
      to: staff.map((s) => s.email),
      subject: `Wabio: сотрудник ${who} удалил аккаунт`,
      text: `Сотрудник ${who} (${user.email}) удалил свой аккаунт в Wabio.\n\n${dealsLine}\n\nДоступ закрыт сразу, данные сотрудника будут стёрты окончательно через ${DELETION_GRACE_DAYS} дней. Если это произошло по ошибке, напишите на crmbolat@outlook.com в течение этого срока.`,
    })
  } catch (e) {
    console.error('account deletion: email failed', e)
  }
}

// Вручную (из консоли/скрипта): вернуть аккаунт в течение срока.
export async function restoreAccount(userId: string) {
  const u = await db.user.findUnique({ where: { id: userId } })
  if (!u?.deletionRequestedAt || !u.deletionOriginalEmail || !u.deletionOriginalCompanyId) return false
  await db.user.update({
    where: { id: userId },
    data: {
      email: u.deletionOriginalEmail,
      companyId: u.deletionOriginalCompanyId,
      deletionRequestedAt: null,
      deletionOriginalEmail: null,
      deletionOriginalCompanyId: null,
    },
  })
  return true
}

// Cron: стираем окончательно тех, у кого срок вышел. Если исходная компания
// осталась без сотрудников (удаляли её целиком) — удаляется и она, вместе со
// всеми данными. Ошибка по одному пользователю не должна останавливать остальных.
export async function purgeDueAccounts() {
  const cutoff = new Date(Date.now() - DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000)
  const due = await db.user.findMany({
    where: { deletionRequestedAt: { lte: cutoff } },
    select: { id: true, deletionOriginalEmail: true, deletionOriginalCompanyId: true },
  })
  let users = 0
  let companies = 0
  for (const u of due) {
    try {
      const companyId = u.deletionOriginalCompanyId
      if (u.deletionOriginalEmail) {
        // Порядок важен: сначала зависимые таблицы Neon Auth, потом сам пользователь.
        await db.$executeRaw`DELETE FROM neon_auth.session WHERE "userId" IN (SELECT id FROM neon_auth."user" WHERE email = ${u.deletionOriginalEmail})`
        await db.$executeRaw`DELETE FROM neon_auth.account WHERE "userId" IN (SELECT id FROM neon_auth."user" WHERE email = ${u.deletionOriginalEmail})`
        await db.$executeRaw`DELETE FROM neon_auth."user" WHERE email = ${u.deletionOriginalEmail}`
      }
      await db.user.delete({ where: { id: u.id } })
      users++
      if (companyId && (await db.user.count({ where: { companyId } })) === 0) {
        await db.company.deleteMany({ where: { id: companyId } })
        companies++
      }
    } catch (e) {
      console.error('account purge failed for', u.id, e)
    }
  }
  return { users, companies }
}
