'use client'

import { useSyncExternalStore } from 'react'

// Широкий экран (lg, от 1024px) или нет. На сервере и при первой отрисовке — null (рисуем оба варианта, как раньше,
// чтобы не было расхождения при гидратации), сразу после — только нужный. Раньше инбокс всегда рисовал и мобильный,
// и десктопный вариант (лишний прятался CSS) — каждый чат в списке и открытая переписка рисовались в несколько раз больше.
const QUERY = '(min-width: 1024px)'

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

export function useIsDesktop(): boolean | null {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => null)
}
