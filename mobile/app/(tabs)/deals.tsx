import { useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native'

import { listDeals, money, type Deal } from '@/lib/deals'
import { usePolling } from '@/lib/usePolling'

function stageColor(stage: Deal['stage']): string {
  if (!stage) return '#a1a1aa'
  if (stage.isWon) return '#16a34a'
  if (stage.isLost) return '#dc2626'
  return '#71717a'
}

export default function DealsScreen() {
  const [deals, setDeals] = useState<Deal[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (silent = false) => {
    if (!silent) setError(null)
    try {
      const data = await listDeals()
      setDeals(data.deals)
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : 'Не удалось загрузить сделки')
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
      data={deals}
      keyExtractor={(d) => d.id}
      refreshing={loading}
      onRefresh={() => load()}
      contentContainerStyle={styles.list}
      ListEmptyComponent={
        <View style={styles.center}>
          <Text style={styles.empty}>Сделок пока нет</Text>
        </View>
      }
      renderItem={({ item }) => (
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
            {item.budget != null && <Text style={styles.budget}>{money(item.budget)}</Text>}
          </View>
          <Text style={styles.contact} numberOfLines={1}>
            {item.contact?.name || (item.contact ? `+${item.contact.waId}` : '—')}
          </Text>
          <View style={styles.cardBottom}>
            <View style={[styles.stageBadge, { backgroundColor: stageColor(item.stage) }]}>
              <Text style={styles.stageText}>{item.stage?.name ?? 'Без этапа'}</Text>
            </View>
            {item.assignee && <Text style={styles.assignee}>{item.assignee}</Text>}
          </View>
        </View>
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
  list: { padding: 12, gap: 8 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderColor: '#e4e4e7', borderRadius: 14, padding: 12, gap: 4 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 16, fontWeight: '600', flex: 1 },
  budget: { fontSize: 14, fontWeight: '700', color: '#16a34a' },
  contact: { fontSize: 13, color: '#71717a' },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  stageBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  stageText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  assignee: { fontSize: 12, color: '#71717a' },
})
