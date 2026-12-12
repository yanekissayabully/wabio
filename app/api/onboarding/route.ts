import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

// GET: чек-лист запуска для владельца и админа — что уже сделано в компании. Считается по данным, ничего не хранит.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ steps: [] })
  const companyId = user.companyId
  const [wa, ig, tg, users, ai, agent, req_, automations, flows, docs, apps, products] = await Promise.all([
    db.whatsAppAccount.count({ where: { companyId, status: 'ACTIVE' } }),
    db.instagramAccount.count({ where: { companyId, status: 'ACTIVE' } }),
    db.telegramAccount.count({ where: { companyId, status: 'ACTIVE' } }),
    db.user.count({ where: { companyId } }),
    db.aiSettings.findUnique({ where: { companyId }, select: { knowledge: true } }),
    db.aiAgent.findUnique({ where: { companyId }, select: { enabled: true } }),
    db.companyRequisites.findUnique({ where: { companyId }, select: { legalName: true, bin: true } }),
    db.automation.count({ where: { companyId } }),
    db.flow.count({ where: { companyId } }),
    db.document.count({ where: { companyId } }),
    db.miniApp.count({ where: { companyId } }),
    db.product.count({ where: { companyId } }),
  ])
  const steps = [
    { key: 'channel', done: wa + ig + tg > 0, href: '/inbox?tab=settings&section=channels' },
    { key: 'requisites', done: !!req_?.legalName && req_?.bin.replace(/\D/g, '').length === 12, href: '/inbox?tab=settings&section=documents' },
    { key: 'catalog', done: products > 0, href: '/inbox?tab=settings&section=catalog' },
    { key: 'team', done: users > 1, href: '/inbox?tab=settings&section=team' },
    { key: 'knowledge', done: !!ai?.knowledge?.trim(), href: '/inbox?tab=settings&section=ai' },
    { key: 'agent', done: !!agent?.enabled, href: '/inbox?tab=settings&section=agent' },
    { key: 'automation', done: automations + flows > 0, href: '/inbox?tab=settings&section=automation' },
    { key: 'document', done: docs > 0, href: '/inbox' },
    { key: 'app', done: apps > 0, href: '/inbox?tab=apps' },
  ]
  return Response.json({ steps })
}
