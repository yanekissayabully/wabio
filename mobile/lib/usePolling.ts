import { useCallback, useEffect, useRef } from 'react'
import { useFocusEffect } from 'expo-router'

// Вызывает fn сразу при показе экрана и затем каждые `ms`, пока экран в
// фокусе. Как и на сайте (app/api/notifications/poll, раз в 5 секунд) —
// обычный поллинг, а не постоянное соединение: на Vercel/Neon нет
// инфраструктуры под сокеты. `silent = true` для фоновых обновлений, чтобы
// сбой сети не затирал уже показанный список ошибкой.
export function usePolling(fn: (silent: boolean) => Promise<void>, ms = 5000) {
  const fnRef = useRef(fn)
  useEffect(() => {
    fnRef.current = fn
  }, [fn])

  useFocusEffect(
    useCallback(() => {
      fnRef.current(false)
      const timer = setInterval(() => fnRef.current(true), ms)
      return () => clearInterval(timer)
    }, [ms])
  )
}
