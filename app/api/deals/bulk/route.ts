import { NextRequest, after } from 'next/server'
import { db } from '@/lib/db'
import { auth } from '@/lib/auth/server'
import { canDeleteDeals } from '@/lib/permissions'
import { dispatchStageEvent } from '@/lib/capi'
import { missingRequirements } from '@/lib/pipelines'
import { onStageChanged } from '@/lib/deal-events'

export const runtime = 'nodejs'

// PATCH: массовое изменение выбранных сделок — доска сделок, режим
// множественного выбора. За один вызов можно сменить этап, ответственного,
// добавить тег и/или проставить значение одного кастомного поля — сразу
// всем выбранным сделкам.
export async function PATCH(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const dealIds: string[] = Array.isArray(body?.dealIds) ? body.dealIds : []
  if (dealIds.length === 0) {
    return Response.json({ error: 'missing_fields', message: 'Нужен хотя бы один dealId' }, { status: 400 })
  }

  // Только сделки своей компании — даже если в запросе подсунут чужой id.
  const owned = await db.deal.findMany({ where: { id: { in: dealIds }, companyId: dbUser.companyId }, select: { id: true } })
  const ids = owned.map((d) => d.id)
  if (ids.length === 0) return Response.json({ error: 'forbidden' }, { status: 403 })

  const data: Record<string, unknown> = {}
  if (typeof body?.stageId === 'string') {
    const stage = await db.pipelineStage.findUnique({ where: { id: body.stageId } })
    if (!stage || stage.companyId !== dbUser.companyId) {
      return Response.json({ error: 'invalid_stage' }, { status: 400 })
    }
    // Обязательные поля этапа: если у части сделок не заполнено — не переносим ни одну и говорим, что заполнить.
    const blocked: string[] = []
    for (const dealId of ids) {
      const missing = await missingRequirements(dealId, stage)
      if (missing.length) blocked.push(missing.join(', '))
    }
    if (blocked.length) {
      return Response.json({ error: 'requirements', message: `У ${blocked.length} из ${ids.length} сделок не заполнено для этапа «${stage.name}»: ${[...new Set(blocked)].join('; ')}` }, { status: 400 })
    }
    data.stageId = stage.id
    data.stageEnteredAt = new Date()
    data.paymentCheckAt = null
    if (stage.isWon) data.wonAt = new Date()
    if (stage.isLost) data.lostAt = new Date()
    if (stage.isWon || stage.isLost) data.chatStatus = 'CLOSED'
  }
  if ('assigneeId' in (body ?? {})) {
    const assigneeId = body.assigneeId || null
    if (assigneeId) {
      const member = await db.user.findUnique({ where: { id: assigneeId } })
      if (!member || member.companyId !== dbUser.companyId) {
        return Response.json({ error: 'invalid_assignee' }, { status: 400 })
      }
    }
    data.assigneeId = assigneeId
    data.assignedAt = assigneeId ? new Date() : null
  }

  if (Object.keys(data).length > 0) {
    // По одной сделке за раз (не updateMany) — журнал действий (ActivityLog)
    // умеет привязать before/after к конкретной сделке только для одиночных
    // update, иначе история изменений в карточке сделки не увидит массовое
    // изменение вообще (updateMany не знает id затронутых строк).
    await Promise.all(ids.map((dealId) => db.deal.update({ where: { id: dealId }, data })))
    // Сменился этап — события в Meta (lib/capi.ts); повтор по уже отправленному не уйдёт.
    if (data.stageId) {
      after(() => Promise.all(ids.map((dealId) => dispatchStageEvent(dealId))))
      ids.forEach((dealId) => onStageChanged(dealId))
    }
  }

  if (typeof body?.addTagId === 'string') {
    const tag = await db.tag.findUnique({ where: { id: body.addTagId } })
    if (!tag || tag.companyId !== dbUser.companyId) {
      return Response.json({ error: 'invalid_tag' }, { status: 400 })
    }
    await db.dealTag.createMany({
      data: ids.map((dealId) => ({ dealId, tagId: tag.id })),
      skipDuplicates: true,
    })
  }

  if (body?.customField && typeof body.customField.fieldId === 'string') {
    const field = await db.dealCustomField.findUnique({ where: { id: body.customField.fieldId } })
    if (!field || field.companyId !== dbUser.companyId) {
      return Response.json({ error: 'invalid_field' }, { status: 400 })
    }
    const value = body.customField.value ?? null
    await Promise.all(ids.map((dealId) => db.dealCustomValue.upsert({
      where: { dealId_fieldId: { dealId, fieldId: field.id } },
      update: { value },
      create: { dealId, fieldId: field.id, value },
    })))
  }

  return Response.json({ ok: true, count: ids.length })
}

// DELETE: массовое удаление сделок — только владелец/администратор (в
// отличие от остальных массовых действий выше, это необратимо).
export async function DELETE(req: NextRequest) {
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const dbUser = await db.user.findUnique({ where: { email: session.user.email } })
  if (!dbUser) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!canDeleteDeals(dbUser)) {
    return Response.json({ error: 'forbidden', message: 'Удалять сделки может только владелец или администратор' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const dealIds: string[] = Array.isArray(body?.dealIds) ? body.dealIds : []
  if (dealIds.length === 0) {
    return Response.json({ error: 'missing_fields', message: 'Нужен хотя бы один dealId' }, { status: 400 })
  }

  const owned = await db.deal.findMany({ where: { id: { in: dealIds }, companyId: dbUser.companyId }, select: { id: true } })
  const ids = owned.map((d) => d.id)
  if (ids.length === 0) return Response.json({ error: 'forbidden' }, { status: 403 })

  const result = await db.deal.deleteMany({ where: { id: { in: ids } } })
  return Response.json({ ok: true, count: result.count })
}
