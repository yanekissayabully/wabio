'use client'

import { useEffect } from 'react'
import * as Sentry from '@sentry/nextjs'

// Ловит ошибки, которые падают настолько высоко, что даже обычный
// error.tsx их не перехватывает (например, в самом корневом layout).
// Про этот экран сам пользователь ничего специально не запросит — если он
// его увидел, значит что-то действительно сломалось, и нам обязательно
// нужно об этом узнать (а не только пользователю).
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="ru">
      <body style={{ background: '#f8f7f3', display: 'grid', placeItems: 'center', minHeight: '100vh', fontFamily: 'sans-serif', textAlign: 'center', padding: '24px' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>Что-то пошло не так</h1>
          <p style={{ color: '#666', marginBottom: 16 }}>Мы уже знаем об этой ошибке и разбираемся.</p>
          <a href="/" style={{ color: '#16a34a', fontWeight: 600 }}>На главную</a>
        </div>
      </body>
    </html>
  )
}
