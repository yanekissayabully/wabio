import * as SecureStore from 'expo-secure-store'

// Два значения на телефоне, оба в защищённом хранилище ОС (Keychain / Keystore):
// - sessionToken — долгоживущая сессия Neon Auth (вход по email и паролю);
// - jwt — короткоживущий токен, которым ходим в API сайта.
const SESSION_KEY = 'wabio.sessionToken'
const JWT_KEY = 'wabio.jwt'

async function read(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key)
  } catch {
    return null
  }
}

async function write(key: string, value: string | null): Promise<void> {
  try {
    if (value === null) await SecureStore.deleteItemAsync(key)
    else await SecureStore.setItemAsync(key, value)
  } catch {
    // Хранилище недоступно — пользователь просто войдёт заново при следующем запуске
  }
}

export const getSessionToken = () => read(SESSION_KEY)
export const setSessionToken = (t: string | null) => write(SESSION_KEY, t)
export const getJwt = () => read(JWT_KEY)
export const setJwt = (t: string | null) => write(JWT_KEY, t)
