import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireAnyUser } from '@/lib/auth/bearer'
import { DEFAULT_CONTRACT_TERMS } from '@/lib/documents'

export const runtime = 'nodejs'

const FIELDS = ['legalName', 'bin', 'address', 'bankName', 'iik', 'bik', 'kbe', 'director', 'directorTitle', 'phone', 'email', 'contractTerms', 'kaspiPayLink'] as const

// GET: реквизиты компании для документов. PUT: изменить (владелец или админ).
export async function GET(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const requisites = await db.companyRequisites.findUnique({ where: { companyId: user.companyId } })
  return Response.json({ requisites, defaultContractTerms: DEFAULT_CONTRACT_TERMS })
}

export async function PUT(req: NextRequest) {
  const user = await requireAnyUser(req)
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.role !== 'OWNER' && user.role !== 'ADMIN') return Response.json({ error: 'forbidden' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (!body) return Response.json({ error: 'invalid_body' }, { status: 400 })
  const data: Record<string, unknown> = {}
  for (const f of FIELDS) if (typeof body[f] === 'string') data[f] = body[f].trim().slice(0, f === 'contractTerms' ? 20000 : 300)
  if (typeof data.bin === 'string') {
    const bin = data.bin.replace(/\D/g, '')
    if (data.bin && bin.length !== 12) return Response.json({ error: 'bad_bin' }, { status: 400 })
    data.bin = bin // только цифры: по ним сверяется получатель в чеке Kaspi
  }
  if (typeof body.vatPayer === 'boolean') data.vatPayer = body.vatPayer
  if (Number.isInteger(body.vatRate) && body.vatRate >= 0 && body.vatRate <= 30) data.vatRate = body.vatRate
  const requisites = await db.companyRequisites.upsert({ where: { companyId: user.companyId }, update: data, create: { companyId: user.companyId, ...data } })
  return Response.json({ requisites })
}
