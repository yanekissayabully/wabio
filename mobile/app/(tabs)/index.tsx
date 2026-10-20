import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'

import { authorizedFetch } from '@/lib/api'
import { signOut } from '@/lib/auth'
import { getSessionToken } from '@/lib/session'

type Me = { user: { id: string; name: string | null; email: string; role: string; companyId: string } }

// Первый рабочий экран мобильного приложения: не список чатов (ещё впереди),
// а просто проверка, что вход и bearer-токен реально работают до конца —
// от /login до ответа сервера. Когда появятся реальные экраны, этот станет
// профилем или уйдёт совсем.
export default function ProfileScreen() {
  const [loading, setLoading] = useState(true)
  const [me, setMe] = useState<Me['user'] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const session = await getSessionToken()
    if (!session) {
      router.replace('/login')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await authorizedFetch<Me>('/api/mobile/me')
      setMe(data.user)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось получить данные')
    } finally {
      setLoading(false)
    }
  }, [])

  // Перепроверяем при каждом возврате на экран — например, после входа.
  useFocusEffect(
    useCallback(() => {
      load()
    }, [load])
  )

  async function onSignOut() {
    await signOut()
    router.replace('/login')
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {error ? (
        <>
          <Text style={styles.error}>{error}</Text>
          <Pressable style={styles.button} onPress={load}>
            <Text style={styles.buttonText}>Повторить</Text>
          </Pressable>
        </>
      ) : me ? (
        <>
          <Text style={styles.title}>Вы вошли</Text>
          <Text style={styles.row}>Имя: {me.name ?? '—'}</Text>
          <Text style={styles.row}>Email: {me.email}</Text>
          <Text style={styles.row}>Роль: {me.role}</Text>
        </>
      ) : null}

      <Pressable style={[styles.button, styles.signOutButton]} onPress={onSignOut}>
        <Text style={styles.buttonText}>Выйти</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12, justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  row: { fontSize: 16, textAlign: 'center' },
  error: { color: '#dc2626', textAlign: 'center' },
  button: { backgroundColor: '#16a34a', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 16 },
  signOutButton: { backgroundColor: '#71717a' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
})
