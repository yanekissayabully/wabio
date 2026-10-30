import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { WebView, type WebViewNavigation } from 'react-native-webview'

import { APP_UA_TOKEN, SITE_URL, START_PATH } from '@/lib/config'

// Приложение показывает сам сайт — поэтому оно всегда 1:1 с мобильной версией
// и не требует отдельной доработки при каждой правке на сайте. Вход проходит
// на самой странице /login сайта: сессия лежит в cookie WebView и переживает
// перезапуск приложения (sharedCookiesEnabled).
const START_URL = `${SITE_URL}${START_PATH}`
const SITE_HOST = new URL(SITE_URL).host

export default function Index() {
  const webRef = useRef<WebView>(null)
  const canGoBack = useRef(false)
  const [failed, setFailed] = useState(false)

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

  const onNavigationStateChange = useCallback((nav: WebViewNavigation) => {
    canGoBack.current = nav.canGoBack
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

  return (
    <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
      <StatusBar style="auto" />
      <WebView
        ref={webRef}
        source={{ uri: START_URL }}
        style={styles.flex}
        applicationNameForUserAgent={APP_UA_TOKEN}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        domStorageEnabled
        javaScriptEnabled
        allowsBackForwardNavigationGestures
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        pullToRefreshEnabled
        startInLoadingState
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator />
          </View>
        )}
        onNavigationStateChange={onNavigationStateChange}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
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
