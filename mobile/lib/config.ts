// Адрес сайта, который показывает приложение. По умолчанию — боевой.
// Для проверки на тестовом окружении: mobile/.env.local →
// EXPO_PUBLIC_API_URL=https://<адрес_preview_деплоя>
export const SITE_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://wabio.kz').replace(/\/$/, '')

// Метка в User-Agent: по ней сайт может понять, что открыт из приложения
// (например, спрятать то, что в приложении не работает).
export const APP_UA_TOKEN = 'WabioApp/1.0'

export const START_PATH = '/inbox'
