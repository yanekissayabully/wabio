// Один адрес API для всех экранов. Берётся из EXPO_PUBLIC_API_URL, по умолчанию —
// боевой сайт. Для локальной разработки можно указать dev-окружение через .env.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://wabio.kz'

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) {
    super(`API ${status}`)
  }
}

// Токен пока не подключён: вход через bearer-токен будет на следующем шаге.
// Сейчас запросы идут без авторизации и вернут 401 на защищённых эндпоинтах.
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, body)
  return body as T
}
