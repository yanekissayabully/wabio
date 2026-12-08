import { NextRequest } from 'next/server'
import { requireAnyUser } from '@/lib/auth/bearer'
import { getAiSettings } from '@/lib/ai'

export const runtime = 'nodejs'

// GET: можно ли пользоваться AI в чате — включён в настройках компании и есть ключ OpenAI (наш или свой у компании).
// Кнопки AI в переписке (components/ai-chat-tools.tsx) без этого не показываются, чтобы не обещать то, что не сработает.
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const settings = await getAiSettings(user.companyId)
  const ready = settings.enabled && (!!process.env.OPENAI_API_KEY || !!settings.apiKey)
  return Response.json({ ready }, { headers: { 'Cache-Control': 'private, max-age=300' } })
}
