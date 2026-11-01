import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

// Пока приложение открыто — показываем уведомление поверх (как обычный банер)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

// Возвращает Expo push token этого устройства или null, если получить нельзя:
// симулятор, отказ в разрешении, нет projectId или платформа не поддерживает
// (например, Expo Go на Android с SDK 53+). Ничего не бросает наружу —
// приложение должно открываться и без уведомлений.
export async function getPushToken(): Promise<string | null> {
  try {
    if (!Device.isDevice) return null
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
    if (!projectId) return null

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Сообщения',
        importance: Notifications.AndroidImportance.MAX,
      })
    }

    let { status } = await Notifications.getPermissionsAsync()
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync())
    if (status !== 'granted') return null

    return (await Notifications.getExpoPushTokenAsync({ projectId })).data
  } catch {
    return null
  }
}

// Скрипт, который выполняется внутри страницы сайта: отправляет токен на
// сервер с cookie сессии (приложение само не авторизуется — вход на сайте).
export function registerScript(token: string): string {
  const body = JSON.stringify({ token, platform: Platform.OS })
  return `
    fetch('/api/push/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ${JSON.stringify(body)} })
      .then(function (r) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'push-register', ok: r.ok })) })
      .catch(function () {});
    true;
  `
}

// Число чатов, ждущих ответа — для значка на иконке. Запрос идёт со страницы
// сайта (cookie сессии); если человек не вошёл, сервер вернёт 401 и значок
// остаётся как был.
export const BADGE_SCRIPT = `
  fetch('/api/push/badge')
    .then(function (r) { return r.ok ? r.json() : null })
    .then(function (j) { if (j && typeof j.count === 'number') window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'badge', count: j.count })) })
    .catch(function () {});
  true;
`

export function setAppBadge(count: number) {
  Notifications.setBadgeCountAsync(count).catch(() => null)
}
