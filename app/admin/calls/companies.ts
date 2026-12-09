import { db } from '@/lib/db'
import { companyCode, rankGlobally } from '@/lib/ids'

export type CompanyOption = { id: string; label: string }

// Компании клиентов для выбора в созвоне: «W-0007 · Барбершоп», новые сверху. Номер считаем по всем компаниям,
// как в основной админке, и только потом прячем служебную компанию удаляемых аккаунтов.
export async function companyOptions(): Promise<CompanyOption[]> {
  const companies = await db.company.findMany({ orderBy: { createdAt: 'desc' }, select: { id: true, name: true, slug: true, createdAt: true } })
  const seq = rankGlobally(companies)
  return companies.filter((c) => c.slug !== '__pending-deletion__').map((c) => ({ id: c.id, label: `${companyCode(seq.get(c.id) ?? 0)} · ${c.name}` }))
}
