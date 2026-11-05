import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react'
import { ActivityIndicator, AppState, BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import * as Notifications from 'expo-notifications'
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview'

import { APP_UA_TOKEN, SITE_URL, START_PATH } from '@/lib/config'
import { BADGE_SCRIPT, getPushToken, registerScript, setAppBadge } from '@/lib/push'

// Приложение показывает сам сайт — поэтому оно всегда 1:1 с мобильной версией
// и не требует отдельной доработки при каждой правке на сайте. Вход проходит
// на самой странице /login сайта: сессия лежит в cookie WebView и переживает
// перезапуск приложения (sharedCookiesEnabled).
const SITE_HOST = new URL(SITE_URL).host

// Путь из данных уведомления (сервер кладёт туда /inbox?chat=<id>) — только
// внутри нашего сайта, на всякий случай не доверяем чему-то другому.
function pathFromNotification(response: Notifications.NotificationResponse | null): string | null {
  const path = response?.notification.request.content.data?.path
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') ? path : null
}

export default function Index() {
  const webRef = useRef<ComponentRef<typeof WebView>>(null)
  const canGoBack = useRef(false)
  const currentUrl = useRef('')
  const pushToken = useRef<string | null>(null)
  const pushRegistered = useRef(false)
  const [startUrl, setStartUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  // Токен регистрируем только когда человек уже вошёл (страница внутри /inbox):
  // запрос идёт со страницы с её cookie сессии. Пока не вошёл — просто ждём.
  const tryRegisterPush = useCallback(() => {
    if (!pushToken.current || pushRegistered.current) return
    const path = currentUrl.current.replace(SITE_URL, '')
    if (!path.startsWith(START_PATH)) return
    webRef.current?.injectJavaScript(registerScript(pushToken.current))
  }, [])

  // Значок на иконке: число чатов, ждущих ответа. Обновляем при возврате в
  // приложение и раз в полминуты, пока оно открыто (в фоне число обновляет
  // сам пуш — сервер присылает его вместе с уведомлением).
  const refreshBadge = useCallback(() => {
    const path = currentUrl.current.replace(SITE_URL, '')
    if (path.startsWith(START_PATH)) webRef.current?.injectJavaScript(BADGE_SCRIPT)
  }, [])

  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refreshBadge()
    }, 30000)
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshBadge()
    })
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [refreshBadge])

  // Холодный старт: если приложение открыли нажатием на уведомление — сразу в нужный чат
  useEffect(() => {
    let cancelled = false
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!cancelled) setStartUrl(`${SITE_URL}${pathFromNotification(response) ?? START_PATH}`)
      })
      .catch(() => {
        if (!cancelled) setStartUrl(`${SITE_URL}${START_PATH}`)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    getPushToken().then((token) => {
      pushToken.current = token
      tryRegisterPush()
    })

    // Приложение уже запущено, нажали на уведомление — переходим в чат внутри сайта
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const path = pathFromNotification(response)
      if (path) webRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(`${SITE_URL}${path}`)}; true;`)
    })
    return () => sub.remove()
  }, [tryRegisterPush])

  // Android: системная кнопка «Назад» ходит по истории сайта, а не закрывает приложение
  useEffect(() => {
    if (Platform.OS !== 'android') return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack.current) {
        webRef.current?.goBack()
        return true
      }
      return false
    })
    return () => sub.remove()
  }, [])

  const onNavigationStateChange = useCallback(
    (nav: WebViewNavigation) => {
      canGoBack.current = nav.canGoBack
      currentUrl.current = nav.url
      tryRegisterPush()
      if (!nav.loading) refreshBadge()
    },
    [tryRegisterPush, refreshBadge]
  )

  const onMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data)
      if (msg?.type === 'push-register' && msg.ok) pushRegistered.current = true
      if (msg?.type === 'badge' && typeof msg.count === 'number') setAppBadge(msg.count)
    } catch {
      // чужие сообщения со страницы игнорируем
    }
  }, [])

  // Свои страницы открываем внутри; всё остальное (tel:, mailto:, wa.me, чужие
  // сайты) — в системных приложениях, иначе человек застрянет внутри чужого сайта.
  const onShouldStartLoadWithRequest = useCallback((req: { url: string }) => {
    try {
      const url = new URL(req.url)
      if ((url.protocol === 'https:' || url.protocol === 'http:') && url.host === SITE_HOST) return true
      if (url.protocol === 'about:' || url.protocol === 'blob:' || url.protocol === 'data:') return true
    } catch {
      return false
    }
    Linking.openURL(req.url).catch(() => null)
    return false
  }, [])

  // Ссылки с target="_blank" (файлы и документы в чате, результат задачи) в WebView
  // сами не открываются — переходим по ним в этом же окне. Чужие адреса — в системных приложениях.
  const onOpenWindow = useCallback(
    (event: { nativeEvent: { targetUrl: string } }) => {
      const url = event.nativeEvent.targetUrl
      if (onShouldStartLoadWithRequest({ url })) webRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(url)}; true;`)
    },
    [onShouldStartLoadWithRequest]
  )

  if (failed) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.title}>Нет соединения</Text>
        <Text style={styles.hint}>Проверьте интернет и попробуйте снова</Text>
        <Pressable
          style={styles.button}
          onPress={() => {
            setFailed(false)
            webRef.current?.reload()
          }}
        >
          <Text style={styles.buttonText}>Повторить</Text>
        </Pressable>
      </SafeAreaView>
    )
  }

  if (!startUrl) return <View style={styles.flex} />

  return (
    <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
      <StatusBar style="auto" />
      <WebView
        ref={webRef}
        source={{ uri: startUrl }}
        style={styles.flex}
        applicationNameForUserAgent={APP_UA_TOKEN}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        domStorageEnabled
        javaScriptEnabled
        allowsBackForwardNavigationGestures
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
        pullToRefreshEnabled
        startInLoadingState
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator />
          </View>
        )}
        onNavigationStateChange={onNavigationStateChange}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onOpenWindow={onOpenWindow}
        onError={() => setFailed(true)}
        onHttpError={(e) => {
          if (e.nativeEvent.statusCode >= 500) setFailed(true)
        }}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  title: { fontSize: 18, fontWeight: '700' },
  hint: { color: '#71717a', textAlign: 'center' },
  button: { backgroundColor: '#16a34a', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 24, marginTop: 12 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
})
