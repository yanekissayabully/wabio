import { useCallback, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router'

import { getChat, sendText, type ChatMessage } from '@/lib/chats'

function bubbleText(m: ChatMessage): string {
  if (m.type === 'text') return m.body ?? ''
  const labels: Record<string, string> = { image: '📷 Фото', video: '🎥 Видео', audio: '🎤 Голосовое', document: '📄 Файл' }
  // Вложения пока не показываем превью — только подпись. Сами картинки/видео
  // в мобильном чате это отдельная задача на потом.
  return (labels[m.type] ?? m.type) + (m.body ? `\n${m.body}` : '')
}

export default function ChatScreen() {
  const { contactId } = useLocalSearchParams<{ contactId: string }>()
  const [title, setTitle] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef<FlatList>(null)

  const load = useCallback(async () => {
    if (!contactId) return
    setError(null)
    try {
      const data = await getChat(contactId)
      setTitle(data.contact.name || `+${data.contact.waId}`)
      setMessages(data.messages)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить переписку')
    } finally {
      setLoading(false)
    }
  }, [contactId])

  useFocusEffect(
    useCallback(() => {
      load()
    }, [load])
  )

  async function onSend() {
    const value = text.trim()
    if (!value || !contactId || sending) return
    setSending(true)
    setText('')
    try {
      await sendText(contactId, value)
      await load()
      listRef.current?.scrollToEnd({ animated: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось отправить')
      setText(value)
    } finally {
      setSending(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title }} />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={[styles.bubble, item.direction === 'OUTBOUND' ? styles.bubbleOut : styles.bubbleIn]}>
              <Text style={item.direction === 'OUTBOUND' ? styles.bubbleTextOut : styles.bubbleTextIn}>{bubbleText(item)}</Text>
            </View>
          )}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        />
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Сообщение"
          value={text}
          onChangeText={setText}
          multiline
          editable={!sending}
        />
        <Pressable style={[styles.sendButton, (!text.trim() || sending) && styles.sendButtonDisabled]} onPress={onSend} disabled={!text.trim() || sending}>
          <Text style={styles.sendButtonText}>{sending ? '…' : '➤'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 12, gap: 6 },
  bubble: { maxWidth: '80%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginVertical: 2 },
  bubbleIn: { alignSelf: 'flex-start', backgroundColor: '#f4f4f5' },
  bubbleOut: { alignSelf: 'flex-end', backgroundColor: '#16a34a' },
  bubbleTextIn: { color: '#18181b', fontSize: 15 },
  bubbleTextOut: { color: '#fff', fontSize: 15 },
  error: { color: '#dc2626', textAlign: 'center', paddingVertical: 4 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#e4e4e7' },
  input: { flex: 1, borderWidth: 1, borderColor: '#d4d4d8', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 120, fontSize: 15 },
  sendButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#16a34a', alignItems: 'center', justifyContent: 'center' },
  sendButtonDisabled: { opacity: 0.4 },
  sendButtonText: { color: '#fff', fontSize: 16 },
})
