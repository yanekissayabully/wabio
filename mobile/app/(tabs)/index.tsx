import { useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'

import { listChats, type Chat } from '@/lib/chats'
import { usePolling } from '@/lib/usePolling'

function formatTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const today = new Date()
  const sameDay = d.toDateString() === today.toDateString()
  return sameDay
    ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
}

export default function ChatsScreen() {
  const [chats, setChats] = useState<Chat[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (silent = false) => {
    if (!silent) setError(null)
    try {
      const data = await listChats()
      setChats(data.chats)
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : 'Не удалось загрузить чаты')
    } finally {
      setLoading(false)
    }
  }, [])

  usePolling(load)

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    )
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
        <Pressable style={styles.retry} onPress={() => load()}>
          <Text style={styles.retryText}>Повторить</Text>
        </Pressable>
      </View>
    )
  }

  return (
    <FlatList
      data={chats}
      keyExtractor={(c) => c.contactId}
      refreshing={loading}
      onRefresh={() => load()}
      ListEmptyComponent={
        <View style={styles.center}>
          <Text style={styles.empty}>Чатов пока нет</Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          onPress={() => router.push({ pathname: '/chat/[contactId]', params: { contactId: item.contactId } })}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(item.name || item.waId).slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={styles.rowBody}>
            <View style={styles.rowTop}>
              <Text style={styles.name} numberOfLines={1}>{item.name || `+${item.waId}`}</Text>
              <Text style={styles.time}>{formatTime(item.lastMessageAt)}</Text>
            </View>
            <Text style={styles.preview} numberOfLines={1}>
              {item.lastDirection === 'OUTBOUND' ? 'Вы: ' : ''}{item.preview}
            </Text>
          </View>
        </Pressable>
      )}
    />
  )
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { color: '#dc2626', textAlign: 'center', marginBottom: 12 },
  retry: { backgroundColor: '#16a34a', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 20 },
  retryText: { color: '#fff', fontWeight: '600' },
  empty: { color: '#71717a' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  rowPressed: { backgroundColor: '#f4f4f5' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#16a34a', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  rowBody: { flex: 1, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#e4e4e7', paddingBottom: 12 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between' },
  name: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  time: { fontSize: 12, color: '#71717a' },
  preview: { fontSize: 14, color: '#52525b', marginTop: 2 },
})
