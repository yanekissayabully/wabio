import { authorizedFetch } from './api'

export type Deal = {
  id: string
  title: string
  budget: number | null
  updatedAt: string
  stage: { id: string; name: string; isWon: boolean; isLost: boolean } | null
  contact: { name: string | null; waId: string } | null
  assignee: string | null
}

export const listDeals = () => authorizedFetch<{ deals: Deal[] }>('/api/mobile/deals')

export function money(n: number | null): string | null {
  if (n == null) return null
  return new Intl.NumberFormat('ru-RU').format(n) + ' ₸'
}
