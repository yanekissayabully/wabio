import { refreshJwt } from './auth'
import { getJwt } from './session'

// Один адрес API для всех экранов. Берётся из EXPO_PUBLIC_API_URL, по умолчанию —
// боевой сайт. Для локальной разработки можно указать dev-окружение через .env.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://wabio.kz'

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) {
    super(`API ${status}`)
  }
}

// Человеческий текст ошибки для экрана: сервер обычно присылает message,
// а при отказе Meta — подробности в details.message (например, "Image is invalid").
export function errorText(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    const b = e.body as { message?: string; details?: { message?: string } } | null
    return b?.message ?? b?.details?.message ?? `${fallback} (код ${e.status})`
  }
  return e instanceof Error ? e.message : fallback
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      // Для загрузки файла (FormData) тип с границей ставит сам fetch — свой
      // JSON-заголовок тут сломал бы разбор формы на сервере.
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, body)
  return body as T
}

// Запрос с авторизацией: если JWT протух (401), обновляем его по сессии и повторяем один раз.
export async function authorizedFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let token = await getJwt()
  try {
    return await apiFetch<T>(path, init, token)
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e
    token = await refreshJwt()
    if (!token) throw e
    return apiFetch<T>(path, init, token)
  }
}
