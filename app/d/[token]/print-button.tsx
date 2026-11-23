'use client'

// Печать или сохранение в PDF через диалог печати браузера (на странице документа кнопка при печати скрыта).
export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="h-10 rounded-xl border border-neutral-300 px-4 text-sm font-semibold print:hidden">
      Печать / PDF
    </button>
  )
}
