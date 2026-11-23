import { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { requireAnyUser } from '@/lib/auth/bearer'
import { db } from '@/lib/db'
import { aiErrorResponse } from '@/lib/ai'
import { MAX_APPS, appSummary, newSlug } from '@/lib/mini-apps'
import { startGeneration } from '@/lib/mini-apps-ai'
import { APP_TEMPLATES } from '@/lib/mini-app-templates'
import { checkRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

const canManage = (role: string) => role === 'OWNER' || role === 'ADMIN'

// GET: приложения компании и витрина шаблонов.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const [apps, jobs] = await Promise.all([
    db.miniApp.findMany({ where: { companyId: user.companyId }, orderBy: { createdAt: 'asc' } }),
    // Незаконченные сборки: экран продолжит их опрашивать, даже если пользователь уходил с вкладки.
    db.miniAppJob.findMany({
      where: { companyId: user.companyId, status: { in: ['pending', 'saving'] }, createdAt: { gte: new Date(Date.now() - 20 * 60_000) } },
      select: { id: true, appId: true, prompt: true, createdAt: true },
    }),
  ])
  return Response.json({
    apps: apps.map((a) => appSummary(a)),
    jobs,
    templates: APP_TEMPLATES.map(({ ready, ...t }) => ({ ...t, ready: !!ready })),
    canManage: canManage(user.role),
  })
}

// POST { templateKey } — поставить готовый шаблон; POST { prompt } — AI собирает новое приложение (фоновое задание).
export async function POST(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!canManage(user.role)) return Response.json({ error: 'forbidden', message: 'Приложения добавляют владелец и админы' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if ((await db.miniApp.count({ where: { companyId: user.companyId } })) >= MAX_APPS) {
    return Response.json({ error: 'limit', message: `Не больше ${MAX_APPS} приложений — удалите ненужные` }, { status: 409 })
  }

  const tpl = APP_TEMPLATES.find((t) => t.key === body?.templateKey && t.ready)
  if (tpl?.ready) {
    const app = await db.miniApp.create({
      data: {
        companyId: user.companyId,
        slug: newSlug(),
        name: tpl.name,
        icon: tpl.icon,
        description: tpl.description,
        html: tpl.ready.html,
        manifest: tpl.ready.manifest as unknown as Prisma.InputJsonValue,
        templateKey: tpl.key,
        createdById: user.id,
      },
    })
    return Response.json({ app: appSummary(app) })
  }

  if (typeof body?.prompt !== 'string') return Response.json({ error: 'invalid', message: 'Опишите приложение' }, { status: 400 })
  if (!(await checkRateLimit(`app-gen:${user.companyId}`, 30, 86_400_000))) {
    return Response.json({ error: 'rate_limited', message: 'На сегодня лимит сборок исчерпан (30 в сутки)' }, { status: 429 })
  }
  try {
    const job = await startGeneration({ companyId: user.companyId, userId: user.id, prompt: body.prompt })
    return Response.json({ jobId: job.id })
  } catch (e) {
    return aiErrorResponse(e)
  }
}
