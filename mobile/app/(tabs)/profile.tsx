import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'

import { authorizedFetch } from '@/lib/api'
import { signOut } from '@/lib/auth'

type Me = { user: { name: string | null; email: string; role: string } }

export default function ProfileScreen() {
  const [loading, setLoading] = useState(true)
  const [me, setMe] = useState<Me['user'] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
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

  useFocusEffect(
    useCallback(() => {
      load()
    }, [load])
  )

  async function onSignOut() {
    await signOut()
    router.replace('/login')
  }

  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : me ? (
        <>
          <Text style={styles.title}>{me.name ?? me.email}</Text>
          <Text style={styles.row}>{me.email}</Text>
          <Text style={styles.row}>{me.role}</Text>
        </>
      ) : null}

      <Pressable style={styles.button} onPress={onSignOut}>
        <Text style={styles.buttonText}>Выйти</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 8, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
  row: { fontSize: 15, color: '#52525b' },
  error: { color: '#dc2626' },
  button: { backgroundColor: '#71717a', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 24, alignSelf: 'stretch' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
})
