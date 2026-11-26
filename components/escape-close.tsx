'use client'

import { useEffect, useRef } from 'react'

// Escape закрывает окно. Открытые окна лежат в стеке: при вложенных (контакт поверх сделки) Esc закрывает только верхнее.
const stack: symbol[] = []

export function useEscapeClose(onClose: () => void, enabled = true) {
  const ref = useRef(onClose)
  useEffect(() => { ref.current = onClose }, [onClose])
  useEffect(() => {
    if (!enabled) return
    const id = Symbol('modal')
    stack.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || stack[stack.length - 1] !== id) return
      e.preventDefault()
      ref.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const i = stack.indexOf(id)
      if (i >= 0) stack.splice(i, 1)
    }
  }, [enabled])
}

// То же как элемент — удобно вставить рядом с крестиком окна, не трогая логику компонента.
export function EscapeClose({ onClose }: { onClose: () => void }) {
  useEscapeClose(onClose)
  return null
}
