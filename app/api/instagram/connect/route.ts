import { auth } from '@/lib/auth/server'
import { db } from '@/lib/db'
import { buildAuthorizeUrl, instagramConfig, signState } from '@/lib/instagram'

export const runtime = 'nodejs'

// GET: начало подключения Instagram — уводит на экран входа Instagram.
// Только владелец и админ компании. Возврат — /api/instagram/callback.
export async function GET(req: Request) {
  const origin = new URL(req.url).origin
  const { data: session } = await auth.getSession()
  if (!session?.user?.email) return Response.redirect(`${origin}/login`)
  const user = await db.user.findUnique({ where: { email: session.user.email } })
  if (!user || (user.role !== 'OWNER' && user.role !== 'ADMIN')) {
    return Response.redirect(`${origin}/inbox?tab=settings&section=channels&instagram=forbidden`)
  }
  const cfg = instagramConfig()
  if (!cfg) return Response.redirect(`${origin}/inbox?tab=settings&section=channels&instagram=not_configured`)
  const state = signState({ userId: user.id, companyId: user.companyId }, cfg.appSecret)
  return Response.redirect(buildAuthorizeUrl(cfg, state))
}
