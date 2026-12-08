'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from '@/lib/i18n/context'

declare global {
  interface Window {
    FB?: any
    fbAsyncInit?: () => void
  }
}

// Виджет "Подключить WhatsApp" через официальный Meta Embedded Signup (v4 —
// v2 отключается Meta 15.10.2026, extras теперь без sessionInfoVersion, сам
// набор продуктов уже зашит в Login Configuration в кабинете Meta, а не в коде).
// Клиент ни разу не видит наш пароль/токен — он логинится прямо на facebook.com,
// а нам в двух параллельных каналах прилетают: (1) code через колбэк FB.login,
// (2) waba_id/phone_number_id через postMessage-событие WA_EMBEDDED_SIGNUP.
// Компания определяется на сервере по сессии залогиненного пользователя —
// сюда её передавать не нужно.
//
// Coexistence — второй режим, тем же config_id, но с featureType в extras:
// номер остаётся рабочим в самом приложении WhatsApp Business на телефоне,
// синхронизируется с Wabio вместо полного переезда (не теряет историю/номер
// из приложения). См. handleConnect(coexistence).
export function WhatsAppConnect({ onConnected }: { onConnected?: () => void }) {
  const router = useRouter()
  const { t, tr } = useLocale()
  const [sdkReady, setSdkReady] = useState(false)
  const [status, setStatus] = useState<'idle' | 'connecting' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const sessionInfo = useRef<{ wabaId?: string; phoneNumberId?: string }>({})

  useEffect(() => {
    if (window.FB) { setSdkReady(true); return }
    if (document.getElementById('facebook-jssdk')) return
    window.fbAsyncInit = function () {
      window.FB?.init({ appId: process.env.NEXT_PUBLIC_META_APP_ID, autoLogAppEvents: true, xfbml: false, version: 'v25.0' })
      setSdkReady(true)
    }
    const script = document.createElement('script')
    script.id = 'facebook-jssdk'
    script.src = 'https://connect.facebook.net/ru_RU/sdk.js'
    script.async = true
    document.body.appendChild(script)
  }, [])

  useEffect(() => {
    // Для coexistence это сообщение не всегда приходит вообще (проверено
    // живьём) — тогда wabaId/phoneNumberId сервер находит сам через
    // debug_token по коду авторизации, см. finish() и app/api/whatsapp/connect.
    function handleMessage(event: MessageEvent) {
      if (!event.origin.endsWith('facebook.com')) return
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'WA_EMBEDDED_SIGNUP' && (data.event === 'FINISH' || data.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING')) {
          sessionInfo.current = { wabaId: data.data?.waba_id, phoneNumberId: data.data?.phone_number_id }
        }
      } catch {
        // не JSON — не наше сообщение (например, служебная релейка самого FB SDK), игнорируем
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  function handleConnect(coexistence: boolean) {
    if (!window.FB) { setStatus('error'); setMessage(t('whatsappConnect.sdkNotReady')); return }

    setStatus('connecting')
    setMessage('')
    sessionInfo.current = {}

    window.FB.login((response: any) => {
      if (response?.authResponse?.code) {
        finish(response.authResponse.code, coexistence)
      } else {
        setStatus('error')
        setMessage(t('whatsappConnect.authCodeFailed'))
      }
    }, {
      config_id: process.env.NEXT_PUBLIC_META_CONFIG_ID,
      response_type: 'code',
      override_default_response_type: true,
      extras: coexistence ? { setup: {}, featureType: 'whatsapp_business_app_onboarding' } : { setup: {} },
    })
  }

  async function finish(code: string, coexistence: boolean) {
    // Обычный флоу — postMessage с waba_id/phone_number_id приходит надёжно,
    // ждём его как раньше. Coexistence — на практике это событие иногда не
    // приходит вообще (проверено живым тестом), тогда просто идём дальше:
    // сервер сам найдёт и wabaId, и phoneNumberId через debug_token по code.
    let waited = 0
    while (!sessionInfo.current.wabaId && waited < (coexistence ? 4000 : 8000)) {
      await new Promise((r) => setTimeout(r, 300))
      waited += 300
    }
    const { wabaId, phoneNumberId } = sessionInfo.current
    if (!coexistence && !wabaId) {
      setStatus('error')
      setMessage(t('whatsappConnect.noWabaData'))
      return
    }

    try {
      const res = await fetch('/api/whatsapp/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, wabaId, phoneNumberId, coexistence }),
      })
      const json = await res.json()
      if (res.ok && json.ok) {
        setStatus('success')
        setMessage(t('whatsappConnect.success', { number: json.displayPhoneNumber ?? phoneNumberId }))
        onConnected?.()
        router.refresh()
      } else {
        setStatus('error')
        setMessage(tr(json.message || json.error) || t('whatsappConnect.connectFailed'))
      }
    } catch {
      setStatus('error')
      setMessage(t('whatsappConnect.serverNetworkError'))
    }
  }

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('whatsappConnect.title')}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{t('whatsappConnect.desc')}</p>
      <button
        onClick={() => handleConnect(false)}
        disabled={!sdkReady || status === 'connecting'}
        className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50"
      >
        {status === 'connecting' ? t('whatsappConnect.connecting') : t('whatsappConnect.title')}
      </button>
      <button
        onClick={() => handleConnect(true)}
        disabled={!sdkReady || status === 'connecting'}
        className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border font-semibold text-foreground transition active:scale-[0.98] disabled:opacity-50"
      >
        {status === 'connecting' ? t('whatsappConnect.connecting') : t('whatsappConnect.coexistenceButton')}
      </button>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{t('whatsappConnect.coexistenceHint')}</p>
      {message && <p className={`mt-3 text-sm ${status === 'error' ? 'text-red-600' : 'text-primary'}`}>{message}</p>}
    </div>
  )
}
