'use client'

import { useEffect, useRef, useState } from 'react'
import { useLocale } from '@/lib/i18n/context'

// Приложение компании в песочнице. Страница внутри iframe не имеет доступа ни к сайту, ни к сети —
// её вызовы window.wabio приходят сюда сообщениями, и уже отсюда (с сессией сотрудника или без неё
// на публичной странице) уходят на rpcUrl. Ответ отправляем только в окно этого iframe.
export function MiniAppFrame({ src, rpcUrl, mode, onOpenChat, className }: { src: string; rpcUrl: string; mode: 'internal' | 'public'; onOpenChat?: (contactId: string) => void; className?: string }) {
  const { tr } = useLocale()
  const ref = useRef<HTMLIFrameElement>(null)
  const openChat = useRef(onOpenChat)
  openChat.current = onOpenChat
  // iframe появляется только после того, как слушатель сообщений подключён: иначе на публичной странице
  // (iframe приходит в HTML с сервера) первые вызовы window.wabio уходят до гидратации и теряются.
  const [listening, setListening] = useState(false)

  useEffect(() => {
    async function onMessage(e: MessageEvent) {
      const win = ref.current?.contentWindow
      if (!win || e.source !== win) return
      const d = e.data as { __wabio?: number; id?: number; method?: unknown; args?: unknown }
      if (!d || d.__wabio !== 1 || typeof d.id !== 'number' || typeof d.method !== 'string') return
      const reply = (payload: { result?: unknown; error?: string }) => win.postMessage({ __wabio: 1, id: d.id, ...payload }, '*')

      if (d.method === 'openChat') {
        const id = Array.isArray(d.args) ? d.args[0] : null
        if (mode === 'internal' && typeof id === 'string' && id && openChat.current) {
          openChat.current(id)
          reply({ result: { ok: true } })
        } else reply({ error: tr("Открыть чат можно только внутри Wabio") })
        return
      }
      try {
        const res = await fetch(rpcUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method: d.method, args: Array.isArray(d.args) ? d.args : [] }) })
        const j = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string }
        reply(res.ok ? { result: j.result ?? null } : { error: tr(j.error) || tr("Ошибка, попробуйте ещё раз") })
      } catch {
        reply({ error: tr("Нет связи, проверьте интернет") })
      }
    }
    window.addEventListener('message', onMessage)
    setListening(true)
    return () => window.removeEventListener('message', onMessage)
  }, [rpcUrl, mode])

  if (!listening) return <div className={className ?? 'h-full w-full'} />
  return (
    <iframe
      ref={ref}
      src={src}
      title="app"
      // Дублирует CSP sandbox из заголовка страницы (/x/<id>): действуют оба, берётся самое строгое.
      sandbox={mode === 'public' ? 'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox' : 'allow-scripts allow-forms allow-modals'}
      className={className ?? 'h-full w-full border-0'}
    />
  )
}
