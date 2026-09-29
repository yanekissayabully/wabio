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
  const { t } = useLocale()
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
    function handleMessage(event: MessageEvent) {
      // ВРЕМЕННО: логируем вообще все postMessage, не только с facebook.com —
      // разбираемся, почему для coexistence не долетает ожидаемое событие.
      // eslint-disable-next-line no-console
      console.log('[WA Embedded Signup] postMessage from', event.origin, ':', event.data)
      if (!event.origin.endsWith('facebook.com')) return
      try {
        const data = JSON.parse(event.data)
        console.log('[WA Embedded Signup] parsed:', data)
        if (data.type === 'WA_EMBEDDED_SIGNUP') {
          if (data.event === 'FINISH' || data.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING') {
            sessionInfo.current = { wabaId: data.data?.waba_id, phoneNumberId: data.data?.phone_number_id }
          } else {
            console.log('[WA Embedded Signup] событие не FINISH, а:', data.event, data.data)
          }
        }
      } catch (e) {
        console.log('[WA Embedded Signup] не JSON:', event.data)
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
      console.log('[WA Embedded Signup] FB.login callback response:', JSON.stringify(response))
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
    // Для coexistence Meta в FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING присылает
    // только waba_id, без phone_number_id (в отличие от обычного FINISH) —
    // номер там уже привязан к приложению на телефоне, а не выбирается заново.
    // Сервер сам найдёт phone_number_id через Graph API по waba_id.
    let waited = 0
    while (!sessionInfo.current.wabaId && waited < 8000) {
      await new Promise((r) => setTimeout(r, 300))
      waited += 300
    }
    console.log('[WA Embedded Signup] после ожидания sessionInfo.current =', JSON.stringify(sessionInfo.current), 'coexistence =', coexistence)
    const { wabaId, phoneNumberId } = sessionInfo.current
    if (!wabaId || (!coexistence && !phoneNumberId)) {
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
        setMessage(json.message || json.error || t('whatsappConnect.connectFailed'))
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
