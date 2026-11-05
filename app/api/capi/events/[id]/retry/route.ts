import { requireCompanyAdmin } from '@/lib/capi-admin'
import { retryEvent } from '@/lib/capi'

export const runtime = 'nodejs'

// POST: повторить неудавшееся событие из журнала.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireCompanyAdmin()
  if (!user) return Response.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  const result = await retryEvent(user.companyId, id)
  return Response.json(result, { status: result.ok ? 200 : 502 })
}
